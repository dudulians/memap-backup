// One day and its answers (her note, Nov 3 2026: "Open the day" took her to
// Notes, and "Change answers" made her go through every card to change one).
// Every question of that day with Yes and No right there: tap the one to
// change (tapping the one already chosen does nothing). The day's notes below. Opened
// from a past day on the path, or a done step (only its questions).
//
// A day before the start (Dec 16 2026, her note on 2.0.3: some kept a history on paper) opens the same sheet with a way
// along the days under the questions: ‹ (the day before) and "Next day", so a notebook is copied day after day without
// going back to the calendar. "Next day" walks up to the day before the start, then says Done.
import { startTransition, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Tracker, TrackerEntry } from "@/types/tracker";
import { cardQuestion } from "@/lib/cardText";
import { getLanguage } from "@/lib/i18n";
import { getNotes, type Note } from "@/lib/notes";
import { haptics } from "@/lib/haptics";
import { cn } from "@/lib/utils";
import { askedAfter, followUpNotNeeded, followUpsInPlace } from "@/lib/pathSteps";
import { noOccasionOn, setNoOccasion } from "@/lib/experiments";
import { noOccasionLabel } from "@/lib/testWords";
import { periodSource } from "@/lib/periodMark";
import { openPeriodCalendar } from "./PeriodMark";

/** an ISO day n days later (or earlier) */
const shift = (iso: string, n: number) => {
  const d = new Date(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)) + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export interface DayWalk {
  /** the first day the way back reaches (a year before the start) */
  from: string;
  /** "Next day" goes up to this day, then the button says Done */
  last: string;
}

export const DaySheet = ({ date, ids, trackers, entries, onSet, onClose, walk, onDay }: {
  /** the day (YYYY-MM-DD); null: closed */
  date: string | null;
  /** only these questions (a step's); all of hers when left out */
  ids?: string[];
  trackers: Tracker[];
  entries: TrackerEntry[];
  /** set (or clear, null) one answer on that day */
  onSet: (trackerId: string, date: string, value: boolean | null) => void;
  onClose: () => void;
  /** earlier days: walk from day to day */
  walk?: DayWalk;
  onDay?: (date: string) => void;
}) => {
  const { t } = useTranslation();
  const ru = getLanguage() === "ru";
  const [notes, setNotes] = useState<Note[]>([]);
  useEffect(() => {
    if (!date) return;
    getNotes().then((ns) => setNotes(ns.filter((n) => n.date === date))).catch(() => setNotes([]));
  }, [date]);
  const list = useMemo(() => trackers.filter((tr) => !tr.archived && tr.source !== "play" && (!ids || ids.includes(tr.id))), [trackers, ids]);
  // a tap shows at once (her note, Dec 13 2026: "No" lit up a moment after the tap): the button changes here first and
  // is painted; the save, with the Today screen under the sheet, follows right after that frame
  const [mine, setMine] = useState<Record<string, boolean>>({});
  useEffect(() => { setMine({}); }, [date]);
  const answer = (id: string) => (id in mine ? mine[id] : entries.find((e) => e.trackerId === id && e.date === date)?.value);
  // a try's "nothing to do" that day ("No urge today"): saved as a "yes", shown as its own answer
  const [noneMine, setNoneMine] = useState<Record<string, boolean>>({});
  useEffect(() => { setNoneMine({}); }, [date]);
  const isNone = (id: string) => (id in noneMine ? noneMine[id] : !!date && noOccasionOn(id, date));
  // a follow-up right after its question, and only when that day's answer asks it ("On period days: …", Dec 17 2026)
  const shownList = followUpsInPlace(list.map((tr) => tr.id), trackers).map((id) => list.find((tr) => tr.id === id)!)
    .filter((tr) => !followUpNotNeeded(tr, trackers, (pid) => answer(pid)));
  const periodId = periodSource(trackers)?.id;
  // the same way the path names a day
  const title = date ? (() => {
    const s = new Date(date + "T00:00:00").toLocaleDateString(ru ? "ru-RU" : "en-US", { weekday: "long", day: "numeric", month: "long", year: walk && date.slice(0, 4) !== String(new Date().getFullYear()) ? "numeric" : undefined });
    return s.charAt(0).toUpperCase() + s.slice(1);
  })() : "";
  const set = (id: string, v: boolean, none = false) => {
    if (!date) return;
    if (answer(id) === v && isNone(id) === none) return;
    haptics.tap();
    if (none || isNone(id)) { setNoneMine((m) => ({ ...m, [id]: none })); setNoOccasion(id, date, none); }
    if (answer(id) === v) return;
    // its follow-ups this answer no longer asks lose their answer for the day ("No" to "Period?" after "On period
    // days: drank 2 litres?" was answered)
    const drop = trackers.filter((tr) => { const a = askedAfter(tr, trackers); return a?.parent.id === id && a.yes !== v && answer(tr.id) !== undefined; }).map((tr) => tr.id);
    setMine((m) => ({ ...m, [id]: v }));
    requestAnimationFrame(() => { window.setTimeout(() => { startTransition(() => { onSet(id, date, v); drop.forEach((d) => { onSet(d, date, null); setNoOccasion(d, date, false); }); }); }, 0); });
  };
  const go = (to: string) => { haptics.tap(); onDay?.(to); };
  const canBack = !!walk && !!date && date > walk.from;
  const nextOn = !!walk && !!date && date < walk.last;

  return (
    <BottomSheet open={!!date} onOpenChange={(o) => { if (!o) onClose(); }} className="h-[88vh]" ariaTitle={title}>
      <div data-day-walk={walk ? "" : undefined} className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 pb-10">
        <h2 className="pr-10 pt-1 text-ms-title font-bold tracking-tight">{title}</h2>
        <p data-day-line className="pb-3 text-ms-main font-semibold text-muted-foreground">{t(walk ? "day.remember" : "day.tapToChange")}</p>
        <div className="space-y-2.5">
          {shownList.map((tr) => {
            const v = answer(tr.id), none = isNone(tr.id), noneText = noOccasionLabel(tr);
            return (
              <div key={tr.id} className="surface rounded-[20px] px-4 py-3">
                <p className="text-ms-main font-semibold leading-snug">{cardQuestion(tr)}</p>
                <div className="seg mt-2.5 w-full" role="group" aria-label={cardQuestion(tr)}>
                  {[true, false].map((val) => (
                    <button key={String(val)} type="button" aria-pressed={v === val && !none} onClick={() => set(tr.id, val)}
                      className={cn("chip min-w-0 flex-1", v === val && !none && "is-on")}>
                      {val ? t("common.yes") : t("common.no")}
                    </button>
                  ))}
                </div>
                {tr.id === periodId && (
                  <button type="button" data-day-period onClick={() => { haptics.tap(); onClose(); window.setTimeout(openPeriodCalendar, 250); }}
                    className="mt-1.5 flex min-h-[44px] w-full items-center gap-2 text-left text-ms-main font-bold text-[hsl(var(--coin-teal))]">
                    <span className="min-w-0 flex-1">{t("period.allDays")}</span><ChevronRight className="h-5 w-5 shrink-0" strokeWidth={2.4} />
                  </button>
                )}
                {/* a day with nothing to do: the same switch look as Yes / No, one wide choice under them */}
                {noneText && (
                  <div className="seg mt-2 w-full">
                    <button type="button" data-no-occasion aria-pressed={none && v === true} onClick={() => set(tr.id, true, true)}
                      className={cn("chip min-w-0 flex-1", none && v === true && "is-on")}>
                      {noneText}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
        {/* along the notebook: the day before, and the next day (Done at the start), under the questions */}
        {walk && date && (
          <div className="mt-5 grid grid-cols-[auto_1fr] gap-2.5">
            <button type="button" data-day-back disabled={!canBack} onClick={() => go(shift(date, -1))} aria-label={t("day.dayBefore")}
              className="quiet-btn min-h-[50px] px-4 disabled:opacity-30">
              <ChevronLeft className="h-5 w-5" strokeWidth={2.6} />
            </button>
            <button type="button" data-day-next onClick={() => { if (nextOn) go(shift(date, 1)); else { haptics.tap(); onClose(); } }}
              className="raised-btn w-full justify-center">
              {nextOn ? <>{t("day.nextDay")} <ChevronRight className="h-5 w-5" strokeWidth={2.6} /></> : t("common.done")}
            </button>
          </div>
        )}
        {notes.length > 0 && (
          <div className="mt-6">
            <p className="pb-2 text-ms-small font-extrabold uppercase tracking-[0.08em] text-muted-foreground">{t("common.notes")}</p>
            <div className="space-y-2">
              {notes.map((n) => (
                <div key={n.id} className="surface whitespace-pre-wrap rounded-[18px] px-4 py-3 text-ms-main leading-snug">{n.text}</div>
              ))}
            </div>
          </div>
        )}
      </div>
    </BottomSheet>
  );
};
