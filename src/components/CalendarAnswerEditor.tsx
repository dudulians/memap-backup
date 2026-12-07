import { useState, useRef, useEffect } from "react";
import { Tracker, TrackerEntry } from "@/types/tracker";
import { Note, getNotes, addNote } from "@/lib/notes";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Button } from "@/components/ui/button";
import { Check, X, FileText, Plus, StickyNote } from "lucide-react";
import { format } from "date-fns";
import { ru as ruLocale } from "date-fns/locale";
import { getTrackerIcon, getCategoryColor } from "@/lib/categoryHelpers";
import { cn } from "@/lib/utils";
import { useTranslation } from "react-i18next";
import { getLanguage } from "@/lib/i18n";
import { localizeTrackerTitle, localizeTrackerQuestion } from "@/lib/trackerLocalize";
import { cardQuestion } from "@/lib/cardText";
import { haptics } from "@/lib/haptics";
import { getEntries } from "@/lib/storage";
import { isoLocal } from "@/lib/doors";
import { track } from "@/lib/analytics";
import { chipsFor, markAsked, reasonChips, reasonKey, reasonLabel, saveReasons } from "@/lib/reasons";

interface CalendarAnswerEditorProps {
  open: boolean;
  onClose: () => void;
  tracker: Tracker;
  date: string;
  existingEntry?: TrackerEntry;
  onSave: (trackerId: string, date: string, value: boolean) => Promise<void>;
  /**
   * Optional. When provided, the editor shows a "Clear answer" button
   * for days that already have an entry. Useful when the user tapped
   * Yes/No accidentally and wants the day to count as un-answered
   * again (so e.g. notifications still fire later in the day).
   */
  onClear?: (trackerId: string, date: string) => Promise<void>;
}

export const CalendarAnswerEditor = ({
  open,
  onClose,
  tracker,
  date,
  existingEntry,
  onSave,
  onClear,
}: CalendarAnswerEditorProps) => {
  const { t } = useTranslation();
  const dateLocale = getLanguage() === "ru" ? ruLocale : undefined;
  // "Monday, 12 October" / «Понедельник, 12 октября»: dates with weekdays (QA, Nov 8 2026)
  const dayTitle = (() => { const x = format(new Date(date + "T00:00:00"), "EEEE, d MMMM", { locale: dateLocale }); return x.charAt(0).toUpperCase() + x.slice(1); })();
  const [selectedValue, setSelectedValue] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);
  const swipeStartX = useRef(0);
  const cardRef = useRef<HTMLDivElement>(null);
  const [swipeOffset, setSwipeOffset] = useState(0);

  const [notes, setNotes] = useState<Note[]>([]);
  const [newNoteText, setNewNoteText] = useState("");
  const [savingNote, setSavingNote] = useState(false);
  const [showNoteInput, setShowNoteInput] = useState(false);

  // "Why?" on a fight or a headache (Nov 10 2026): the reasons of a "yes" day, changed right here
  const chipIds = reasonChips(tracker);
  const [reasonTags, setReasonTags] = useState<string[]>([]);

  useEffect(() => {
    if (open) {
      setSelectedValue(existingEntry?.value ?? null);
      setSwipeOffset(0);
      setNewNoteText("");
      setShowNoteInput(false);
      getNotes().then(all => setNotes(all.filter(n => n.date === date)));
      // from storage, not the calendar's copy (the chips save straight there)
      getEntries().then((all) => setReasonTags(all.find((e) => e.trackerId === tracker.id && e.date === date)?.tags ?? [])).catch(() => setReasonTags([]));
    }
  }, [open, existingEntry, date, tracker.id]);

  const toggleReason = async (chip: string) => {
    haptics.tap();
    const next = reasonTags.includes(chip) ? reasonTags.filter((x) => x !== chip) : [...reasonTags, chip];
    setReasonTags(next);
    await saveReasons([{ trackerId: tracker.id, date, tags: next }]);
    markAsked([reasonKey({ trackerId: tracker.id, date })], "saved", isoLocal(new Date()));
    track("reasons_saved", { answers: 1, chips: next.length, words: false, from: "calendar" });
  };

  const categoryColor = getCategoryColor(tracker.category);
  const formattedDate = format(new Date(date + "T00:00:00"), "MMMM d, yyyy", { locale: dateLocale });
  const yesIsSignificant = tracker.problemWhen === "yes";

  const handleSave = async (value: boolean) => {
    setSaving(true);
    try {
      await onSave(tracker.id, date, value);
      setSelectedValue(value);
      haptics.success();
    } finally {
      setSaving(false);
    }
  };

  const handleClear = async () => {
    if (!onClear) return;
    setSaving(true);
    try {
      await onClear(tracker.id, date);
      setSelectedValue(null);
      haptics.tap();
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleSaveNote = async () => {
    if (!newNoteText.trim()) return;
    setSavingNote(true);
    try {
      const note = await addNote({ date, text: newNoteText.trim(), linkedPatternId: tracker.id });
      setNotes(prev => [...prev, note]);
      haptics.success();
      setNewNoteText("");
      setShowNoteInput(false);
      window.dispatchEvent(new CustomEvent("memap-notes-changed"));
    } finally {
      setSavingNote(false);
    }
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    swipeStartX.current = e.touches[0].clientX;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    const diff = e.touches[0].clientX - swipeStartX.current;
    setSwipeOffset(Math.max(-100, Math.min(100, diff)));
  };

  const handleTouchEnd = () => {
    if (Math.abs(swipeOffset) > 60) {
      handleSave(swipeOffset > 0 ? true : false);
    }
    setSwipeOffset(0);
  };

  return (
    <BottomSheet
      open={open}
      onOpenChange={(isOpen) => !isOpen && onClose()}
      className="h-auto max-h-[80vh]"
      ariaTitle={dayTitle}
    >
      <div className="px-6 pt-3 pb-2 flex-shrink-0">
        <h2 className="text-ms-main font-semibold">
          {dayTitle}
        </h2>
      </div>

      {/* Body opts out of vaul drag so internal scroll is unimpeded.
          Dismiss-by-drag still works from the pill / top header. */}
      <div className="flex-1 min-h-0 overflow-y-auto px-6 space-y-4 pb-8">
          {/* Tracker breadcrumb — small, muted. Title sits here as a
              "which tracker is this" hint; the actual question (below)
              is the visual anchor since the user is here to answer it.
              Same hierarchy as TrackerDetails / Today card list. */}
          <p className="text-ms-small text-muted-foreground flex items-center gap-1.5">
            {(() => {
              const CIcon = getTrackerIcon(tracker.title, tracker.category);
              return <CIcon className="h-3.5 w-3.5 text-muted-foreground" strokeWidth={1.75} />;
            })()}
            <span>{localizeTrackerTitle(tracker.title)}</span>
          </p>

          {/* Question card with swipe */}
          <div
            ref={cardRef}
            className="relative overflow-hidden rounded-2xl bg-muted/30 p-4"
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
          >
            <div
              className={cn(
                "absolute inset-y-0 left-0 w-16 flex items-center justify-center transition-opacity",
                swipeOffset < -30 ? "opacity-100" : "opacity-0"
              )}
              style={{ backgroundColor: `hsl(var(--${yesIsSignificant ? "strong" : "balanced"}) / 0.2)` }}
            >
              <X className="h-6 w-6" style={{ color: `hsl(var(--${yesIsSignificant ? "strong" : "balanced"}))` }} />
            </div>
            <div
              className={cn(
                "absolute inset-y-0 right-0 w-16 flex items-center justify-center transition-opacity",
                swipeOffset > 30 ? "opacity-100" : "opacity-0"
              )}
              style={{ backgroundColor: `hsl(var(--${yesIsSignificant ? "balanced" : "strong"}) / 0.2)` }}
            >
              <Check className="h-6 w-6" style={{ color: `hsl(var(--${yesIsSignificant ? "balanced" : "strong"}))` }} />
            </div>

            <div
              className="relative z-10 transition-transform"
              style={{ transform: `translateX(${swipeOffset * 0.3}px)` }}
            >
              {/* Question is the visual anchor here — the user is
                  filling in a past day's answer, so the question
                  itself (with its qualifiers) needs to read like a
                  headline. Same `text-ms-main font-medium leading-snug`
                  treatment as TrackerDetails. */}
              <p className="text-ms-main font-medium leading-snug text-foreground">{cardQuestion(tracker)}</p>
            </div>
          </div>

          {/* Yes/No buttons. Neutral: the chosen answer is just white,
              same rule as the evening card (rose/mint read as wrong/right).
              The "tap or swipe" hint under them is gone (1.8.0). */}
          <div className="grid grid-cols-2 gap-3">
            {[false, true].map((v) => (
              <Button
                key={String(v)}
                variant="ghost"
                onClick={() => handleSave(v)}
                disabled={saving}
                aria-pressed={selectedValue === v}
                className={cn(
                  "h-14 rounded-2xl text-ms-main transition-all border-[1.5px]",
                  selectedValue === v
                    ? "border-foreground bg-foreground/15 font-bold"
                    : "border-foreground/[0.18] bg-foreground/[0.05] font-medium hover:bg-foreground/10"
                )}
              >
                {v ? t("common.yes") : t("common.no")}
              </Button>
            ))}
          </div>

          {/* Clear-answer affordance — only visible when this day
              already has an entry AND the parent wired up onClear.
              Lets the user "un-answer" a day so it counts as
              untracked again (handy when she ticked something off
              by reflex and wants the notification to fire later, or
              just wants the day to show as empty in the calendar). */}
          {onClear && existingEntry && (
            <button
              type="button"
              onClick={handleClear}
              disabled={saving}
              className="block mx-auto text-ms-small text-muted-foreground hover:text-destructive underline underline-offset-2 transition-colors disabled:opacity-50"
            >
              {t("calendarEditor.clearAnswer")}
            </button>
          )}

          {/* "Why?": a fight or a headache on this day, its reasons as chips (saved on tap) */}
          {selectedValue === true && chipIds.length > 0 && (
            <div data-reason-inline>
              <p className="text-ms-main font-semibold text-muted-foreground">{t("why.step")}</p>
              <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label={t("why.step")}>
                {chipsFor(tracker, reasonTags).map((c) => (
                  <button key={c} type="button" aria-pressed={reasonTags.includes(c)} onClick={() => toggleReason(c)} className={cn("chip", reasonTags.includes(c) && "is-on")}>
                    {reasonLabel(t, c)}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Divider */}
          <div className="border-t border-border/40" />

          {/* Notes section */}
          <div className="space-y-3">
            {notes.length > 0 && (
              <p className="text-ms-main font-semibold text-muted-foreground flex items-center gap-2">
                <StickyNote className="h-4 w-4 text-[hsl(var(--coin-gold))]" />
                {t("calendarEditor.notesForDay")}
              </p>
            )}

            {/* Existing notes */}
            {notes.length > 0 && (
              <div className="space-y-2">
                {notes.map(note => (
                  <button
                    key={note.id}
                    type="button"
                    onClick={() => { onClose(); window.dispatchEvent(new CustomEvent("memap-open-notes", { detail: { date } })); }}
                    className="block w-full text-left px-4 py-3 rounded-[18px] bg-foreground/[0.06] border border-foreground/[0.1] active:scale-[0.99] transition-transform"
                  >
                    <p className="text-ms-main leading-snug text-foreground whitespace-pre-line line-clamp-5">{note.text}</p>
                  </button>
                ))}
              </div>
            )}

            {/* Prominent Add note button — full width, visible */}
            {!showNoteInput && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowNoteInput(true)}
                style={{ touchAction: "manipulation" }}
                className="w-full rounded-xl h-10 text-ms-small gap-1.5 border-dashed border-primary/40 text-primary hover:bg-primary/5"
              >
                <Plus className="h-4 w-4" />
                {t("calendarEditor.addNoteForDay")}
              </Button>
            )}

            {/* New note input */}
            {showNoteInput && (
              <div className="space-y-2 animate-fade-in">
                <textarea
                  autoFocus
                  value={newNoteText}
                  onChange={e => setNewNoteText(e.target.value)}
                  placeholder={t("calendarEditor.noteInputPh")}
                  rows={3}
                  className="w-full text-ms-small rounded-xl border border-border bg-muted/30 p-3 resize-none focus:outline-none focus:ring-2 focus:ring-primary/30 placeholder:text-muted-foreground"
                />
                <div className="flex gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => { setShowNoteInput(false); setNewNoteText(""); }}
                    className="flex-1 rounded-full text-ms-small h-8"
                  >
                    {t("common.cancel")}
                  </Button>
                  <Button
                    size="sm"
                    onClick={handleSaveNote}
                    disabled={savingNote || !newNoteText.trim()}
                    className="flex-1 rounded-full text-ms-small h-8"
                  >
                    {t("calendarEditor.saveNote")}
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
    </BottomSheet>
  );
};
