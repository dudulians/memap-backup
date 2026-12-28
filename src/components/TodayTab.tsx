import { roomForQuestions } from "@/lib/freeVersion";
import React, { useState, useEffect, useMemo, useRef } from "react";
import { isoLocal } from "@/lib/doors";
import { useTranslation } from "react-i18next";
import { Tracker, TrackerEntry } from "@/types/tracker";
import { calendarOnly } from "@/lib/periodMark";
import { getPol } from "@/lib/genderPolish";
import { PeriodDays } from "./PeriodCalendar";
import { getTrackers, getEntries, saveEntries, saveVisibleTrackers } from "@/lib/storage";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { avatarUrl, getAvatar } from "@/lib/avatar";
import { mapPicFor } from "@/lib/islands";
import { cn } from "@/lib/utils";
import { Plus, Settings as SettingsIcon, Play, X, Lightbulb, Flame, Shuffle, Bell, Trash2, Check, ListChecks, GripVertical, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { getDoorState } from "@/lib/doors";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { TrackerSettingsModal } from "./TrackerSettingsModal";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { getTrackerIcon } from "@/lib/categoryHelpers";
import { getRandomIdeas } from "@/lib/lifeStreams";
import { localizeTrackerTitle, localizeTrackerQuestion } from "@/lib/trackerLocalize";
import { cardQuestion } from "@/lib/cardText";
import { Carousel, CarouselContent, CarouselItem, CarouselNext, CarouselPrevious } from "@/components/ui/carousel";
import { DuplicateTrackerDialog } from "./DuplicateTrackerDialog";
import { TrackerDetails } from "./TrackerDetails";
import { AddTrackerModal } from "./AddTrackerModal";
import { DailySession } from "./DailySession";
import { EveningPath } from "./EveningPath";
import { DaySheet, type DayWalk } from "./DaySheet";
import { EarlierDays } from "./EarlierDays";
import { addDaysIso, dayParts, extendPathStart, markTaskDone, pathModel, pathStart, type Step, type TaskId } from "@/lib/pathSteps";
import { earliestDay, noteEarlierDay } from "@/lib/earlierDays";
import { haptics } from "@/lib/haptics";
import { DateSelector } from "./DateSelector";
import {
  getNotificationSettings,
  saveNotificationSettings,
  scheduleNotification,
  requestNotificationPermissionDetailed,
  openPhoneSettings,
} from "@/lib/notifications";

import { SwipeableTrackerCard } from "./SwipeableTrackerCard";
import { calculateStreak, isStreakMilestone } from "@/lib/streaks";
import { isToday, format } from "date-fns";
import { ru as ruLocale } from "date-fns/locale";
import { getLanguage } from "@/lib/i18n";
import confetti from "canvas-confetti";
import { isPlayful } from "@/lib/playful";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { uuid } from "@/lib/uuid";

/** "today": the path only (her note, Nov 3 2026: nothing below it).
 *  "questions": her own tab with all her questions, always open, and the
 *  reminder (her: "список вопросов должен быть где-то, не мозолить глаза,
 *  но чтобы было очевидно", like the old main screen). */
export const TodayTab = ({ view = "today", onBack }: { view?: "today" | "questions"; onBack?: () => void } = {}) => {
  const { t } = useTranslation();
  const dateLocale = getLanguage() === "ru" ? ruLocale : undefined;
  // No pop-up windows (her note, Nov 10 2026: "все тех окна уберем"). What a pop-up used to say
  // now shows in place: a quiet "Deleted: … · Undo" line in the list, a plain line when an answer
  // couldn't be saved, the reminder card itself saying it's on.
  const [undoLine, setUndoLine] = useState<{ text: string; undo: () => Promise<void> } | null>(null);
  const undoTimer = useRef<number | null>(null);
  const offerUndo = (text: string, undo: () => Promise<void>) => {
    if (undoTimer.current) window.clearTimeout(undoTimer.current);
    setUndoLine({ text, undo });
    undoTimer.current = window.setTimeout(() => setUndoLine(null), 12000);
  };
  useEffect(() => () => { if (undoTimer.current) window.clearTimeout(undoTimer.current); }, []);
  const runUndo = async () => {
    const line = undoLine;
    if (!line) return;
    if (undoTimer.current) window.clearTimeout(undoTimer.current);
    setUndoLine(null);
    haptics.tap();
    await line.undo();
  };
  // stays until the next answer saves
  const [saveFailed, setSaveFailed] = useState(false);
  const [trackers, setTrackers] = useState<Tracker[]>([]);
  const [entries, setEntries] = useState<TrackerEntry[]>([]);
  const [loading, setLoading] = useState(true);
  // Ideas of the day snapshot. Re-roll whenever the user switches language so
  // the carousel text refreshes immediately (the selection is localized at the
  // moment getRandomIdeas runs, so a stale snapshot would still render in the
  // old language).
  const [randomIdeas, setRandomIdeas] = useState(() => getRandomIdeas(4));
  useEffect(() => {
    const handler = () => setRandomIdeas(getRandomIdeas(4));
    window.addEventListener("memap-language-changed", handler);
    return () => window.removeEventListener("memap-language-changed", handler);
  }, []);
  const [ideasDismissed, setIdeasDismissed] = useState(() => localStorage.getItem("memap_ideas_dismissed") === "true");
  // Notification opt-in banner. Shows when notifs aren't enabled and the
  // user hasn't dismissed the prompt. Hidden forever after dismiss —
  // they can still enable from Settings → Daily Reminders.
  const [notifBannerDismissed, setNotifBannerDismissed] = useState(
    () => localStorage.getItem("memap_notif_banner_dismissed") === "true"
  );
  const [notifsEnabled, setNotifsEnabled] = useState(
    () => getNotificationSettings().enabled
  );
  // the card answers in place: why it couldn't turn on, or "on · 20:00" for a moment
  const [notifErr, setNotifErr] = useState<string | null>(null);
  const [notifJustOn, setNotifJustOn] = useState<string | null>(null);
  // the phone said no: the card's line gets "Open Settings"; back with them allowed, the card says "on" (v202)
  const [notifDenied, setNotifDenied] = useState(false);
  useEffect(() => {
    const on = () => { const s = getNotificationSettings(); setNotifErr(null); setNotifDenied(false); setNotifsEnabled(true); setNotifJustOn(s.time); window.setTimeout(() => setNotifJustOn(null), 3000); };
    window.addEventListener("memap-reminder-on", on);
    return () => window.removeEventListener("memap-reminder-on", on);
  }, []);

  // Drives the soft halo pulse on the floating "+" FAB. Fires ONLY on
  // the user's first day if they haven't yet created their own
  // tracker via the Add modal — encourages discovery without nagging.
  // Once they create even one, or once we roll past day 1, the pulse
  // stops forever. Computed reactively on entries/trackers changes.
  const [shouldPulseFab, setShouldPulseFab] = useState(false);
  useEffect(() => {
    const compute = async () => {
      try {
        const flag =
          localStorage.getItem("memap_added_own_tracker") === "true";
        if (flag) {
          setShouldPulseFab(false);
          return;
        }
        const [entriesData, trackersData] = await Promise.all([
          getEntries(),
          getTrackers(),
        ]);
        const uniqueDates = new Set(entriesData.map((e) => e.date));
        const hasStarters = trackersData.some((tr) => !tr.archived);
        // First day = at most ONE unique answered date (today). After
        // the user has answered on a second calendar day, the pulse is
        // suppressed — they're past the "haven't discovered + yet"
        // window and we don't want to nag forever.
        setShouldPulseFab(hasStarters && uniqueDates.size <= 1);
      } catch (err) {
        console.error("[TodayTab] FAB pulse check failed:", err);
        setShouldPulseFab(false);
      }
    };
    compute();
    window.addEventListener("memap-entries-changed", compute);
    window.addEventListener("memap-trackers-changed", compute);
    return () => {
      window.removeEventListener("memap-entries-changed", compute);
      window.removeEventListener("memap-trackers-changed", compute);
    };
  }, []);

  useEffect(() => {
    const sync = () => setIdeasDismissed(localStorage.getItem("memap_ideas_dismissed") === "true");
    window.addEventListener("memap-settings-changed", sync);
    return () => window.removeEventListener("memap-settings-changed", sync);
  }, []);
  const [duplicateDialogOpen, setDuplicateDialogOpen] = useState(false);
  const [duplicateTracker, setDuplicateTracker] = useState<Tracker | null>(null);
  // Tracks whether the duplicate found is archived — drives the
  // dialog's CTA copy ("Restore from archive" vs. "Open existing").
  const [duplicateIsArchived, setDuplicateIsArchived] = useState(false);
  const [pendingTracker, setPendingTracker] = useState<Tracker | null>(null);
  // Multi-select mode for the regular tracker list. When on, tapping a
  // card toggles its selection instead of opening its details, and a
  // bottom action bar shows "Удалить (N)" / "Готово". Lets the user
  // wipe several onboarding cards at once instead of opening each one.
  // Play trackers stay outside this mode — they have their own
  // ✓/× per-card buttons + "Удалить все игровые" action.
  const [selectionMode, setSelectionMode] = useState(false);
  // Open by default (her ask: "я бы не сворачивала вопросы, чтоб главный
  // экран не был пустым"). The arrow still folds it.
  const [listOpen, setListOpen] = useState(true);
  const [selectedTrackerIds, setSelectedTrackerIds] = useState<Set<string>>(new Set());
  const [selectedTrackerForDetails, setSelectedTrackerForDetails] = useState<Tracker | null>(null);
  const [selectedTrackerIndex, setSelectedTrackerIndex] = useState<number>(0);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [trackerToDelete, setTrackerToDelete] = useState<Tracker | null>(null);
  const [addTrackerModalOpen, setAddTrackerModalOpen] = useState(false);
  const [dailySessionOpen, setDailySessionOpen] = useState(false);
  // A step on Today's path answers one topic only (Aurora, Nov 2 2026).
  // a past day in parts (dayParts): the parts, the one open now, and how many of the day's questions were answered before it
  const [step, setStep] = useState<{ ids?: string[]; title?: string; redo?: boolean; parts?: string[][]; at?: number; before?: number } | null>(null);
  // onboarding v7: the first real check-in (its date), then "Your world has begun"
  const [firstCheckin, setFirstCheckin] = useState<string | null>(null);
  useEffect(() => {
    const go = async (e: Event) => {
      const { date, ids } = (e as CustomEvent<{ date: string; ids?: string[] }>).detail ?? {};
      if (!date) return;
      await loadData();
      extendPathStart(date);
      setPlayMode(false);
      setSelectedDate(date);
      setStep(ids?.length ? { ids } : null);
      setFirstCheckin(date);
      setDailySessionOpen(true);
    };
    window.addEventListener("memap-first-checkin", go);
    return () => window.removeEventListener("memap-first-checkin", go);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const endFirst = (ids?: string[]) => {
    if (!firstCheckin) return false;
    const date = firstCheckin;
    setFirstCheckin(null);
    window.setTimeout(() => window.dispatchEvent(new CustomEvent("memap-world-begun", { detail: { date, ids } })), 200);
    return true;
  };
  // When true, the next session opens in random-play mode (10 random new
  // templates, saved as source="play" trackers). Reset after the session
  // closes so the next manual ▶ tap goes back to normal mode.
  const [playMode, setPlayMode] = useState(false);
  // Nonce that bumps every time the user starts a new play round. Used
  // as part of DailySession's `key` so a fresh deck is built even when
  // the user re-enters play mode while playMode was already true.
  const [playRoundNonce, setPlayRoundNonce] = useState(0);

  // Selected date for viewing/editing entries (default: today)
  const [selectedDate, setSelectedDate] = useState(() => 
    isoLocal(new Date())
  );
  const answeredOn = (date: string, list: TrackerEntry[] = entries) => new Set(list.filter((e) => e.date === date).map((e) => e.trackerId));
  // "Question 6 of 15" over the whole day, and "Keep going" to its next part (her note, Dec 13 2026: the swipe filled
  // 4 of 15 of a past day and the rest had to be tapped one by one)
  const dayCount = (() => {
    if (!step?.parts || step.at === undefined) return undefined;
    const parts = step.parts, at = step.at, got = answeredOn(selectedDate);
    const all = parts.flat();
    const next = parts.findIndex((p, i) => i > at && p.some((id) => !got.has(id)));
    return {
      before: step.before ?? 0,
      total: all.length,
      done: all.filter((id) => got.has(id)).length,
      onNext: next < 0 ? undefined : () => setStep({ ...step, ids: parts[next], at: next, before: all.filter((id) => got.has(id)).length }),
    };
  })();

  const today = isoLocal(new Date());
  const isViewingToday = selectedDate === today;

  const [answerAsk, setAnswerAsk] = useState(0);
  // "Answer now" on an island's sheet (Index stores which questions).
  useEffect(() => {
    if (view !== "today" || trackers.length === 0) return;
    let wanted: { ids?: string[]; title?: string } | null = null;
    try {
      wanted = JSON.parse(sessionStorage.getItem("memap_answer_now") || "null");
      sessionStorage.removeItem("memap_answer_now");
    } catch { /* nothing to open */ }
    if (!wanted?.ids?.length) return;
    setStep({ ids: wanted.ids, title: wanted.title });
    setSelectedDate(isoLocal(new Date()));
    setDailySessionOpen(true);
  }, [trackers.length, answerAsk]);
  // asked while Today is already on screen (a question just added: "Answer now", Dec 19 2026): Index stores it first
  useEffect(() => {
    const ask = () => window.setTimeout(() => setAnswerAsk((k) => k + 1), 60);
    window.addEventListener("memap-answer-now", ask);
    return () => window.removeEventListener("memap-answer-now", ask);
  }, []);

  useEffect(() => {
    loadData();
  }, []);

  // Outbound notification: fire memap-add-modal-opened on the rising
  // edge of addTrackerModalOpen so Index can lazily trigger the
  // "+" mini-tour the first time the user reaches this surface.
  // Ref-tracked so the event only fires on true closed→open
  // transitions, not on the initial mount when both are false.
  const wasAddTrackerOpenRef = useRef(false);
  useEffect(() => {
    if (addTrackerModalOpen && !wasAddTrackerOpenRef.current) {
      window.dispatchEvent(new Event("memap-add-modal-opened"));
    }
    wasAddTrackerOpenRef.current = addTrackerModalOpen;
  }, [addTrackerModalOpen]);

  // Auto-close any open swipe-reveal rows whenever a modal/sheet
  // opens on top — otherwise an open card peeks out behind the
  // dimmed backdrop and ruins the focus of the modal (the user's
  // "things spill out of bounds" complaint when adding a tracker
  // and seeing a swiped card behind the duplicate-detection
  // dialog). Outside-click in the rows would catch most cases via
  // the tap that triggered the modal, but this is belt-and-braces.
  useEffect(() => {
    if (
      addTrackerModalOpen ||
      sheetOpen ||
      dailySessionOpen ||
      deleteDialogOpen ||
      duplicateDialogOpen
    ) {
      window.dispatchEvent(new Event("memap-close-swipe-rows"));
    }
  }, [
    addTrackerModalOpen,
    sheetOpen,
    dailySessionOpen,
    deleteDialogOpen,
    duplicateDialogOpen,
  ]);

  // Re-pull entries whenever another view (TrackerDetails, calendar, session)
  // persists a change. Keeps Today's Yes/No pills in sync after edits.
  useEffect(() => {
    const sync = () => { loadData(); };
    const openSession = (e: Event) => {
      // If the open-session event carries a play-mode hint (e.g. coming
      // back from Notes that was launched from a play round), enter play
      // mode with a fresh nonce so a new round starts.
      const detail = (e as CustomEvent).detail as { play?: boolean } | undefined;
      if (detail?.play) {
        setPlayMode(true);
        setPlayRoundNonce((n) => n + 1);
      }
      // Always tonight in local time (a reminder tapped after midnight UTC
      // or an app left open overnight must not save to the wrong day).
      setSelectedDate(isoLocal(new Date()));
      setDailySessionOpen(true);
    };
    // the evening check after morning answers (Dec 6 2026): today's answers, each one changeable
    const checkToday = () => { setDayOpen({ date: isoLocal(new Date()) }); };
    const scrollToPlay = () => {
      setListOpen(true);
      // Wait a tick so trackers have re-rendered after a play round.
      setTimeout(() => {
        const el = document.getElementById("play-round-section");
        if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 100);
    };
    window.addEventListener("memap-entries-changed", sync);
    window.addEventListener("memap-trackers-changed", sync);
    // Index dispatches this on cold launch when there are unanswered
    // questions for today, and TodayTab dispatches it from the session card.
    // Both paths land here so DailySession ownership stays in TodayTab.
    window.addEventListener("memap-open-session", openSession);
    window.addEventListener("memap-check-today", checkToday);
    window.addEventListener("memap-scroll-to-play", scrollToPlay);
    return () => {
      window.removeEventListener("memap-entries-changed", sync);
      window.removeEventListener("memap-trackers-changed", sync);
      window.removeEventListener("memap-open-session", openSession);
      window.removeEventListener("memap-check-today", checkToday);
      window.removeEventListener("memap-scroll-to-play", scrollToPlay);
    };
  }, []);

  const loadData = async () => {
    const [trackersData, entriesData] = await Promise.all([
      getTrackers(),
      getEntries(),
    ]);
    // Filter archived FIRST so the Cards screen never shows archived
    // trackers — they live in Settings → Trackers (eye toggle) only.
    // Without this, archiving via the swipe-reveal silently bounced
    // back: archiveTrackerById set local state to the filtered list,
    // but saveTrackers fired memap-trackers-changed, which triggered
    // loadData (without the filter), re-pulling the archived tracker
    // into state and putting the row right back on screen.
    const visibleTrackers = trackersData.filter((t) => !t.archived);
    const sortedTrackers = [...visibleTrackers].sort((a, b) => {
      if (a.sortIndex !== undefined && b.sortIndex !== undefined) {
        return a.sortIndex - b.sortIndex;
      }
      if (a.sortIndex !== undefined) return -1;
      if (b.sortIndex !== undefined) return 1;
      return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    });
    setTrackers(sortedTrackers);
    setEntries(entriesData);
    setLoading(false);
  };

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;

    if (over && active.id !== over.id) {
      const oldIndex = trackers.findIndex((t) => t.id === active.id);
      const newIndex = trackers.findIndex((t) => t.id === over.id);

      const newTrackers = arrayMove(trackers, oldIndex, newIndex);
      const trackersWithIndex = newTrackers.map((t, index) => ({
        ...t,
        sortIndex: index,
      }));

      setTrackers(trackersWithIndex);
      await saveVisibleTrackers(trackersWithIndex);
    }
  };

  const getSelectedDateEntry = (trackerId: string) => {
    return entries.find(
      (e) => e.trackerId === trackerId && e.date === selectedDate
    );
  };

  const datesWithEntries = useMemo(() => {
    return Array.from(new Set(entries.map((e) => e.date)));
  }, [entries]);

  // Remove an entry for (trackerId, date). Used by DailySession's
  // smart Undo button — popping the saved Yes/No so the day reads
  // as truly un-answered (notifications fire later, calendar dot
  // disappears, threshold count decrements). Best-effort error
  // handling: a storage failure shows a plain line on Today but doesn't
  // block the UI which has already optimistically updated.
  // One day's answers, changed one at a time (DaySheet): set, or clear with null. A day before the start walks from day
  // to day (walk), for a history kept on paper (Dec 16 2026).
  const [dayOpen, setDayOpen] = useState<{ date: string; ids?: string[]; walk?: DayWalk } | null>(null);
  // Earlier days: the page with the months before the start (Dec 16 2026)
  const [earlierOpen, setEarlierOpen] = useState(false);
  const openEarlyDay = (date: string) => {
    const start = pathStart(isoLocal(new Date()));
    // the way back reaches a year before the start; "Next day" walks up to the day before the start as it is now
    setDayOpen({ date, walk: { from: earliestDay(start), last: addDaysIso(start, -1) } });
  };
  // The day's answers sheet saves a tap after it is painted, as a transition (Dec 13 2026): quick taps build on the
  // last one even before the Today screen shows it, so none is lost
  const dayAnswersAhead = useRef<TrackerEntry[] | null>(null);
  useEffect(() => { if (dayAnswersAhead.current === entries) dayAnswersAhead.current = null; }, [entries]);
  useEffect(() => { if (!dayOpen) dayAnswersAhead.current = null; }, [dayOpen]);
  const setDayAnswer = async (trackerId: string, date: string, value: boolean | null) => {
    const base = dayAnswersAhead.current ?? entries;
    const old = base.find((e) => e.trackerId === trackerId && e.date === date);
    // a day before the start: in the start's own week on a young path it joins week 1 (extendPathStart); earlier, it is
    // an earlier day, kept out of the flame (src/lib/earlierDays.ts)
    if (value !== null && !old) { extendPathStart(date); noteEarlierDay(date, base.some((e) => e.date === date)); }
    const rest = base.filter((e) => e !== old);
    const next = value === null ? rest : [...rest, { ...(old ?? { id: uuid(), trackerId, date }), value }];
    dayAnswersAhead.current = next;
    setEntries(next);
    try { await saveEntries(next); setSaveFailed(false); } catch (err) { console.warn("[DaySheet] save failed", err); setSaveFailed(true); }
  };

  const handleClearEntryForDate = async (trackerId: string, date: string) => {
    const updatedEntries = entries.filter(
      (e) => !(e.trackerId === trackerId && e.date === date),
    );
    setEntries(updatedEntries);
    try {
      await saveEntries(updatedEntries);
      setSaveFailed(false);
    } catch (err) {
      console.warn("[Today] clear failed", err);
      setSaveFailed(true);
    }
  };

  // a past day moves a young path's start back only once an answer is saved for it (persona walk,
  // Nov 9 2026: just opening "Answer for Saturday" and closing it changed "67 days" to "66")
  const pendingStart = useRef<string | null>(null);
  const handleAnswer = async (trackerId: string, value: boolean) => {
    if (pendingStart.current && pendingStart.current === selectedDate) { extendPathStart(selectedDate); pendingStart.current = null; }
    const existingEntry = getSelectedDateEntry(trackerId);

    if (existingEntry) {
      const updatedEntries = entries.map((e) =>
        e.id === existingEntry.id ? { ...e, value } : e
      );
      setEntries(updatedEntries);
      try { await saveEntries(updatedEntries); setSaveFailed(false); }
      catch (err) { console.warn("[Today] save failed", err); setSaveFailed(true); }
    } else {
      // a day before the start the path did not take in: an earlier day (src/lib/earlierDays.ts)
      noteEarlierDay(selectedDate, entries.some((e) => e.date === selectedDate));
      const newEntry: TrackerEntry = {
        id: uuid(),
        trackerId,
        date: selectedDate,
        value,
      };
      const updatedEntries = [...entries, newEntry];
      setEntries(updatedEntries);
      try { await saveEntries(updatedEntries); setSaveFailed(false); }
      catch (err) { console.warn("[Today] save failed", err); setSaveFailed(true); }

      if (isViewingToday) {
        const streak = calculateStreak(trackerId, updatedEntries);
        // never over a hard answer (persona walk, Nov 9 2026: confetti fell as "my partner shouted at me" got its "yes")
        const tr = trackers.find((x) => x.id === trackerId);
        const hard = !!tr && value === (tr.problemWhen === "yes");
        // and not with "Games and rewards" off (Nov 9 2026)
        if (isStreakMilestone(streak.currentStreak) && !hard && isPlayful()) {
          triggerConfetti();
        }
      }
    }

    // Notification queue refresh used to live here, gated on
    // isViewingToday. Now centralised in App.tsx via the
    // memap-entries-changed listener (saveEntries dispatches that
    // event), so EVERY entry write — Cards swipe, Play swipe,
    // calendar edit, undo, multi-select bulk — refreshes the queue
    // uniformly. One source of truth, no per-callsite plumbing.
  };

  const triggerConfetti = () => {
    confetti({
      particleCount: 100,
      spread: 70,
      origin: { y: 0.6 },
      colors: ['#FF6B6B', '#4ECDC4', '#FFE66D', '#A8E6CF'],
    });
  };

  // Returns both active and archived matches. Active is preferred —
  // if both an active and an archived copy somehow coexist (shouldn't
  // happen, but safer to handle), the active one wins. The caller
  // uses `isArchived` to drive different dialog copy & CTAs (restore
  // from archive vs. open existing).
  const checkForDuplicate = async (
    title: string,
    category: Tracker["category"],
  ): Promise<{ tracker: Tracker; isArchived: boolean } | null> => {
    const normalizedTitle = title.trim().toLowerCase();
    // Read fresh from storage so archived ones (which aren't in our
    // local state — we filter them out in loadData) are still seen.
    const all = await getTrackers();
    const matches = all.filter(
      (t) =>
        t.title.trim().toLowerCase() === normalizedTitle &&
        t.category === category,
    );
    if (matches.length === 0) return null;
    const active = matches.find((t) => !t.archived);
    if (active) return { tracker: active, isArchived: false };
    return { tracker: matches[0], isArchived: true };
  };

  const restoreFromArchive = async (id: string) => {
    if (!(await roomForQuestions())) return;
    const all = await getTrackers();
    const restored = all.map((t) => (t.id === id ? { ...t, archived: false } : t));
    await saveVisibleTrackers(restored);
    setTrackers(restored.filter((t) => !t.archived));
    haptics.success();
    // no pop-up: the question is back in the list
  };

  // Enable daily reminders inline from the Cards-screen banner. Asks
  // for permission, saves the default 20:00 time + enabled flag, and
  // schedules. On failure the banner itself says why, in plain words,
  // until the next try; on success it shows "on · 20:00" for a moment.
  const handleEnableNotifs = async () => {
    setNotifErr(null);
    const result = await requestNotificationPermissionDetailed();
    if (!result.granted) {
      const r = result.reason;
      setNotifErr(t(r === "denied" ? "permissions.lineDenied" : r === "unsupported" || r === "insecure-origin" ? "permissions.lineNoApp" : "permissions.lineUnknown"));
      setNotifDenied(r === "denied");
      return;
    }
    setNotifDenied(false);
    const current = getNotificationSettings();
    const next = { ...current, enabled: true };
    saveNotificationSettings(next);
    scheduleNotification(next);
    haptics.success();
    setNotifJustOn(next.time);
    setNotifsEnabled(true);
    window.setTimeout(() => setNotifJustOn(null), 3000);
  };

  const handleDismissNotifBanner = () => {
    localStorage.setItem("memap_notif_banner_dismissed", "true");
    setNotifBannerDismissed(true);
  };

  // Shared helper: records the "user has created a tracker" flag and
  // immediately silences the FAB pulse. Called from every path that
  // results in a new tracker on the user's list:
  //   • createTrackerDirectly (Daily Ideas carousel, duplicate-confirm
  //     "create anyway")
  //   • handleTrackerAdded — passed as onTrackerAdded callback to both
  //     AddTrackerModal instances (FAB and header "+")
  // Without this in the AddTrackerModal path the FAB kept pulsing
  // even after the user successfully added a tracker — the modal
  // saves via its own internal flow and only fires onTrackerAdded.
  const markTrackerAdded = () => {
    try {
      localStorage.setItem("memap_added_own_tracker", "true");
    } catch {
      /* private mode — non-blocking */
    }
    setShouldPulseFab(false);
  };

  const handleTrackerAdded = () => {
    markTrackerAdded();
    loadData();
  };

  const createTrackerDirectly = async (newTracker: Tracker) => {
    const updatedTrackers = [...trackers, newTracker];
    await saveVisibleTrackers(updatedTrackers);
    setTrackers(updatedTrackers);
    markTrackerAdded();
  };

  // Promote a play-round card to a regular tracker — drop the source
  // marker so it leaves the "Play round" section and joins normal cards.
  const promotePlayTracker = async (tracker: Tracker) => {
    const updated = trackers.map((t) =>
      t.id === tracker.id ? { ...t, source: undefined } : t
    );
    await saveVisibleTrackers(updated);
    setTrackers(updated);
    // no pop-up: the card moves up into the regular list
  };

  // Bulk-delete all play-marked trackers + their entries. Heavy hammer,
  // so an "Undo" line stays in the list for a while.
  const deleteAllPlayCards = async () => {
    const playIds = new Set(
      trackers.filter((t) => t.source === "play").map((t) => t.id)
    );
    if (playIds.size === 0) return;
    const previousTrackers = trackers;
    const previousEntries = entries;
    const updatedTrackers = trackers.filter((t) => !playIds.has(t.id));
    const updatedEntries = entries.filter((e) => !playIds.has(e.trackerId));
    setTrackers(updatedTrackers);
    setEntries(updatedEntries);
    await saveVisibleTrackers(updatedTrackers);
    await saveEntries(updatedEntries);
    offerUndo(t("today.playRoundClearedDesc", { count: playIds.size }), async () => {
      await saveVisibleTrackers(previousTrackers);
      await saveEntries(previousEntries);
      setTrackers(previousTrackers);
      setEntries(previousEntries);
    });
  };

  // Bulk-promote: drop the source="play" marker from every play-round
  // tracker so they all join the regular cards in one tap. Mirror image
  // of deleteAllPlayCards. No pop-up: the cards visibly join the list.
  const keepAllPlayCards = async () => {
    const playIds = new Set(
      trackers.filter((t) => t.source === "play").map((t) => t.id)
    );
    if (playIds.size === 0) return;
    const updatedTrackers = trackers.map((t) =>
      playIds.has(t.id) ? { ...t, source: undefined } : t
    );
    setTrackers(updatedTrackers);
    await saveVisibleTrackers(updatedTrackers);
  };

  const handleAddIdea = async (idea: any) => {
    const dup = await checkForDuplicate(idea.title, idea.category);

    if (dup) {
      const newTracker: Tracker = {
        id: uuid(),
        title: idea.title,
        questionText: idea.questionText,
        category: idea.category,
        answerType: idea.answerType || "boolean",
        periodDays: idea.periodDays,
        threshold: idea.threshold,
        problemWhen: idea.problemWhen,
        adviceAboveThreshold: idea.adviceAboveThreshold,
        createdAt: new Date().toISOString(),
      };

      setPendingTracker(newTracker);
      setDuplicateTracker(dup.tracker);
      setDuplicateIsArchived(dup.isArchived);
      setDuplicateDialogOpen(true);
      return;
    }

    const newTracker: Tracker = {
      id: uuid(),
      title: idea.title,
      questionText: idea.questionText,
      category: idea.category,
      answerType: idea.answerType || "boolean",
      periodDays: idea.periodDays,
      threshold: idea.threshold,
      problemWhen: idea.problemWhen,
      adviceAboveThreshold: idea.adviceAboveThreshold,
      createdAt: new Date().toISOString(),
    };

    await createTrackerDirectly(newTracker);
  };

  const handleOpenExisting = () => {
    setDuplicateDialogOpen(false);
    if (duplicateTracker) {
      const index = trackers.findIndex(t => t.id === duplicateTracker.id);
      setSelectedTrackerForDetails(duplicateTracker);
      setSelectedTrackerIndex(index >= 0 ? index : 0);
      setSheetOpen(true);
    }
  };

  const handleCreateAnyway = async () => {
    setDuplicateDialogOpen(false);
    if (pendingTracker) {
      await createTrackerDirectly(pendingTracker);
      setPendingTracker(null);
      setDuplicateTracker(null);
    }
  };

  // Internal — archive any tracker by id. Toast with undo. Used by
  // both the existing TrackerDetails action and the new swipe-reveal
  // archive action on the Cards list.
  const archiveTrackerById = async (archivedId: string) => {
    const target = trackers.find((t) => t.id === archivedId);
    if (!target) return;
    const archivedTitle = localizeTrackerTitle(target.title);
    const updatedTrackers = trackers.map((t) =>
      t.id === archivedId ? { ...t, archived: true } : t,
    );
    await saveVisibleTrackers(updatedTrackers);
    setTrackers(updatedTrackers.filter((t) => !t.archived));

    // Archive feels destructive ("my card disappeared!"), so a quiet
    // "Archived: … · Undo" line stays in the list for a while (it used
    // to be a pop-up). Settings → My questions can bring it back later.
    offerUndo(t("today.archivedToastTitle", { title: archivedTitle }), async () => {
      // Re-read from storage so the undo works even if other edits
      // happened in the meantime.
      const fresh = await getTrackers();
      const restored = fresh.map((tr) =>
        tr.id === archivedId ? { ...tr, archived: false } : tr,
      );
      await saveVisibleTrackers(restored);
      setTrackers(restored.filter((tr) => !tr.archived));
    });
  };

  // Archive flow used from TrackerDetails — closes the sheet, then
  // delegates to the internal archive-by-id helper.
  const handleArchiveTracker = async () => {
    if (!selectedTrackerForDetails) return;
    const id = selectedTrackerForDetails.id;
    setSheetOpen(false);
    setSelectedTrackerForDetails(null);
    await archiveTrackerById(id);
  };

  // Core delete flow. Removes the tracker, persists, shows the
  // "Undo" line in the list. Used by both the confirm-dialog path (regular cards)
  // and the no-confirm path (play-round cards — see deletePlayCard).
  const performTrackerDelete = async (deleted: Tracker) => {
    const previousTrackers = trackers;
    const updatedTrackers = trackers.filter(t => t.id !== deleted.id);
    await saveVisibleTrackers(updatedTrackers);
    setTrackers(updatedTrackers);

    offerUndo(t("today.deletedLine", { title: localizeTrackerTitle(deleted.title) }), async () => {
      const allTrackers = await getTrackers();
      const restored = [...allTrackers.filter(t => t.id !== deleted.id), deleted];
      await saveVisibleTrackers(restored);
      setTrackers(previousTrackers);
    });
  };

  const handleDeleteTracker = async () => {
    if (!trackerToDelete) return;
    const deleted = trackerToDelete;
    setDeleteDialogOpen(false);
    setSheetOpen(false);
    setSelectedTrackerForDetails(null);
    setTrackerToDelete(null);
    await performTrackerDelete(deleted);
  };

  // Play-card delete: skip the confirmation dialog entirely. Random-
  // round cards are throwaway by design — the user's mental model is
  // "swipe-discard"; an "Are you sure?" dialog after every X-tap was
  // friction. The "Undo" line in the list is the safety net (12 s to bring
  // it back), which mirrors how the bulk "Clear all" works.
  const deletePlayCard = async (tracker: Tracker) => {
    await performTrackerDelete(tracker);
  };

  const exitSelectionMode = () => {
    setSelectionMode(false);
    setSelectedTrackerIds(new Set());
  };

  const toggleTrackerSelection = (id: string) => {
    setSelectedTrackerIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleBulkDelete = async () => {
    const ids = Array.from(selectedTrackerIds);
    if (ids.length === 0) return;
    const idSet = new Set(ids);
    const previousTrackers = trackers;
    const deleted = trackers.filter((t) => idSet.has(t.id));
    const updatedTrackers = trackers.filter((t) => !idSet.has(t.id));
    await saveVisibleTrackers(updatedTrackers);
    setTrackers(updatedTrackers);
    exitSelectionMode();

    offerUndo(
      ids.length === 1 && deleted[0]
        ? t("today.deletedLine", { title: localizeTrackerTitle(deleted[0].title) })
        : t("today.bulkDeletedTitle", { count: ids.length }),
      async () => {
        const allTrackers = await getTrackers();
        // Restore by union with what's currently saved (in case
        // entries were edited in the meantime).
        const stillThere = new Set(allTrackers.map((tr) => tr.id));
        const restored = [
          ...allTrackers,
          ...deleted.filter((tr) => !stillThere.has(tr.id)),
        ];
        await saveVisibleTrackers(restored);
        setTrackers(previousTrackers);
      },
    );
  };

  const handleUpdateTracker = async (updatedTracker: Tracker) => {
    const updatedTrackers = trackers.map(t =>
      t.id === updatedTracker.id ? updatedTracker : t
    );
    await saveVisibleTrackers(updatedTrackers);
    setTrackers(updatedTrackers);
    setSelectedTrackerForDetails(updatedTracker);
  };

  const handleOpenTrackerDetails = (tracker: Tracker) => {
    const index = trackers.findIndex(t => t.id === tracker.id);
    setSelectedTrackerForDetails(tracker);
    setSelectedTrackerIndex(index >= 0 ? index : 0);
    setSheetOpen(true);
  };

  const handleNavigateTracker = (direction: "prev" | "next") => {
    let newIndex = selectedTrackerIndex;
    if (direction === "prev" && selectedTrackerIndex > 0) {
      newIndex = selectedTrackerIndex - 1;
    } else if (direction === "next" && selectedTrackerIndex < trackers.length - 1) {
      newIndex = selectedTrackerIndex + 1;
    }
    setSelectedTrackerIndex(newIndex);
    setSelectedTrackerForDetails(trackers[newIndex]);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-muted-foreground">{t("loading")}</p>
      </div>
    );
  }

  // "Deleted: … · Undo" in place of the old pop-up: part of the list, no box around it
  const undoRow = undoLine && (
    <div data-undo-line className="flex items-center gap-3 animate-fade-in">
      <p className="flex-1 min-w-0 text-ms-main font-medium leading-snug text-muted-foreground">{undoLine.text}</p>
      <button type="button" onClick={runUndo} className="h-10 shrink-0 px-1 text-ms-main font-bold text-[hsl(var(--coin-teal))]">
        {t("today.undo")}
      </button>
    </div>
  );

  if (trackers.length === 0) {
    const emptyAvatar = avatarUrl(getAvatar());
    return (
      // Nothing to answer yet, in the new look (her note, Nov 4 2026: the first
      // screens kept the old design): her boat waiting, one line, one button.
      <div className="flex min-h-[calc(100dvh-15rem)] flex-col items-center justify-center px-6 pb-10 text-center">
        <span aria-hidden="true" className="path-boat relative block h-[120px] w-[120px]">
          <span className="bob">
            <img className="art-day" src={mapPicFor("sailboat", false)} alt="" />
            <img className="art-night" src={mapPicFor("sailboat", true)} alt="" />
            {emptyAvatar && <img className="who" src={emptyAvatar} alt="" />}
          </span>
        </span>
        <p className="mt-4 text-ms-title font-bold leading-tight tracking-tight">{t("today.emptyTitle")}</p>
        <p className="mt-2 max-w-xs text-ms-main font-medium leading-snug text-muted-foreground">{t("today.emptyHint")}</p>
        <button type="button" onClick={() => { haptics.tap(); setAddTrackerModalOpen(true); }} className="raised-btn mt-7">
          <Plus className="h-5 w-5" strokeWidth={2.6} />
          {t("today.addFirst")}
        </button>
        {getPol() !== "male" && <button type="button" data-empty-period onClick={() => { haptics.tap(); window.dispatchEvent(new Event("memap-open-period")); }} className="mt-3 h-11 text-ms-main font-bold text-[hsl(var(--coin-teal))]">{t("period.onlyKeep")}</button>}
        {/* the last question just deleted: the way back stays right here */}
        {undoRow && <div className="mt-6 w-full max-w-xs text-left">{undoRow}</div>}

        <AddTrackerModal
          open={addTrackerModalOpen}
          onClose={() => setAddTrackerModalOpen(false)}
          onTrackerAdded={handleTrackerAdded}
        />
      </div>
    );
  }

  // only the period calendar (periodMark.ts): Today is the calendar, a question is there for whoever wants one
  if (view === "today" && calendarOnly(trackers)) {
    return (
      <PeriodDays inline>
        <button type="button" data-calendar-add onClick={() => { haptics.tap(); setAddTrackerModalOpen(true); }} className="mt-3 flex h-11 w-full items-center justify-center gap-1.5 text-ms-main font-bold text-[hsl(var(--coin-teal))]">
          <Plus className="h-5 w-5" strokeWidth={2.6} /> {t("period.addQuestion")}
        </button>
        <AddTrackerModal open={addTrackerModalOpen} onClose={() => setAddTrackerModalOpen(false)} onTrackerAdded={handleTrackerAdded} />
      </PeriodDays>
    );
  }

  const selectedDateObj = new Date(selectedDate + "T00:00:00");
  const isSelectedDateToday = isToday(selectedDateObj);

  return (
    <div className="space-y-6">
      {/* An answer that didn't save: a plain line, until the next one saves */}
      {saveFailed && (
        <p role="alert" data-save-failed className="text-ms-main font-semibold leading-snug text-destructive">
          {t("today.saveFailedLine")}
        </p>
      )}
      {/* Daily Session Mode. The "see my patterns" exit on the completion
          screen needs Index to swap the active tab — we dispatch
          `memap-switch-tab` and Index listens. */}
      {dailySessionOpen && (
        <DailySession
          trackers={trackers}
          entries={entries}
          selectedDate={selectedDate}
          onAnswer={handleAnswer}
          onClearAnswer={handleClearEntryForDate}
          onClose={() => {
            const ids = step?.ids;
            setDailySessionOpen(false);
            setPlayMode(false);
            setStep(null);
            loadData();
            if (endFirst(ids)) return;
            // came here from an island on the Map: back there (Index)
            window.dispatchEvent(new Event("memap-trip-done"));
          }}
          onComplete={() => {
            const ids = step?.ids;
            setDailySessionOpen(false);
            setPlayMode(false);
            setStep(null);
            loadData();
            if (endFirst(ids)) return;
            window.dispatchEvent(new Event("memap-trip-done"));
          }}
          onGoToPatterns={() => {
            setDailySessionOpen(false);
            setPlayMode(false);
            loadData();
            window.dispatchEvent(
              new CustomEvent("memap-switch-tab", { detail: { tab: "patterns", open: "all" } })
            );
          }}
          onDateChange={firstCheckin ? undefined : setSelectedDate}
          autoComplete={!!firstCheckin}
          onPlayRandom={async () => {
            // Refresh trackers from storage BEFORE building the next
            // round's deck. Without this, async tracker writes from
            // the round that just finished (handleAnswer fires-and-
            // forgets) might not have propagated to React state yet,
            // and the new deck would treat just-saved play trackers
            // as "doesn't exist" — re-suggesting the SAME template
            // the user just answered. User reported exactly this:
            // answered "no" to "thought-about-leaving" in round 1,
            // got it again in round 2, both copies stayed. Awaiting
            // loadData closes that race.
            await loadData();
            setPlayMode(true);
            setPlayRoundNonce((n) => n + 1);
          }}
          playMode={playMode}
          onlyIds={step?.ids}
          stepTitle={step?.title}
          dayCount={dayCount}
          includeAnswered={!!step?.redo}
          // Re-mount the session whenever play mode turns on or a new
          // round is requested, so each round gets a fresh shuffle.
          key={playMode ? `play-${playRoundNonce}` : step ? `step-${(step.ids ?? []).join(",")}-${step.redo ? "redo" : ""}` : "normal"}
        />
      )}

      {/* Today's path (Aurora UX; step 1 Oct 31, steps not evenings Nov 2
          2026): replaces the "Last 7 days" door card and the lone "Answer
          tonight's N" button. Each topic step starts its own short deck;
          the gold task opens the thing it teaches; the chest opens the
          report on the Map. */}
      {view === "today" && (
      <EveningPath
        trackers={trackers}
        entries={entries}
        onStartStep={(s: Step, title: string, redo?: boolean) => {
          // changing answers: just the ones she taps (DaySheet), not every card again
          if (redo) { setDayOpen({ date: isoLocal(new Date()), ids: s.trackerIds }); return; }
          setStep({ ids: s.trackerIds, title, redo });
          setSelectedDate(isoLocal(new Date()));
          setDailySessionOpen(true);
        }}
        onTask={(task: TaskId) => {
          const toMap = (section?: string) =>
            window.dispatchEvent(new CustomEvent("memap-switch-tab", { detail: section ? { tab: "patterns", open: "all", section, back: true } : { tab: "patterns" } }));
          if (task === "note") window.dispatchEvent(new CustomEvent("memap-open-notes", { detail: {} }));
          else if (task === "calendar") { markTaskDone("calendar"); toMap("overview"); }
          else if (task === "chart") { markTaskDone("chart"); toMap("trends"); }
          else if (task === "map") { markTaskDone("map"); toMap(); }
          else { markTrackerAdded(); setAddTrackerModalOpen(true); }
        }}
        onOpenReport={() => {
          try { localStorage.setItem("memap_patterns_section", "findings"); } catch { /* ignore */ }
          window.dispatchEvent(new CustomEvent("memap-switch-tab", { detail: { tab: "patterns", open: "all", back: true } }));
        }}
        onOpenMap={() => window.dispatchEvent(new CustomEvent("memap-switch-tab", { detail: { tab: "patterns" } }))}
        onFillDay={(date, redo, ids) => {
          if (redo) { setDayOpen({ date }); return; }
          pendingStart.current = date;
          // from the path a missed day is one short part (ids), and its next parts follow; from the calendar it is the whole day
          const parts = ids && date < isoLocal(new Date()) ? dayParts(trackers, date) : [];
          const at = ids ? parts.findIndex((p) => p.length === ids.length && p.every((id, i) => id === ids[i])) : -1;
          const got = answeredOn(date);
          setStep(ids ? (at >= 0 && parts.length > 1 ? { ids, parts, at, before: parts.flat().filter((id) => got.has(id)).length } : { ids }) : null);
          setSelectedDate(date);
          setDailySessionOpen(true);
        }}
        onOpenDay={(date) => setDayOpen({ date })}
        onEarlier={(date) => (date ? openEarlyDay(date) : setEarlierOpen(true))}
      />
      )}

      <EarlierDays open={earlierOpen} onClose={() => setEarlierOpen(false)} start={pathStart(isoLocal(new Date()))} trackers={trackers} entries={entries}
        onPick={openEarlyDay} />

      <DaySheet date={dayOpen?.date ?? null} ids={dayOpen?.ids} trackers={trackers} entries={entries}
        onSet={setDayAnswer} onClose={() => setDayOpen(null)} walk={dayOpen?.walk}
        onDay={(date) => setDayOpen((d) => (d ? { ...d, date } : d))} />

      {/* "Answer for yesterday" lives in tonight's bubble on the path now
          (Aurora step 2): a "Fill in Tuesday?" chip when one of the last
          two days is empty. */}


      {/* "Happened just now?" (DoorQuickLog) left Today in Aurora step 2;
          it moves into the mystery's island on the Map as "Log a fight"
          (plan §3.2.8). */}

      {/* Tracker list — Cards mode. Split into regular cards and
          "Play round" cards (created by random-play mode). Play cards
          live in their own section so users can prune/promote them
          without polluting their real tracking surface. */}
      {(view === "questions" || !trackers.some((tr) => !tr.archived)) && (() => {
        // Belt-and-braces: also exclude archived here even though
        // loadData should have already filtered them out. Defends
        // against any future code path that puts an archived tracker
        // into state without going through loadData.
        const regularTrackers = trackers.filter((tr) => tr.source !== "play" && !tr.archived);
        const playTrackers = trackers.filter((tr) => tr.source === "play" && !tr.archived);

        // Door questions go by their door name, like everywhere else.
        const doorState = getDoorState();
        const doorNameOf = (id: string) => {
          if (!doorState) return null;
          const doorId = doorState.trackerId === id ? doorState.id : doorState.extra?.find((x) => x.trackerId === id)?.id;
          return doorId ? t(`doors.${doorId}.name`) : null;
        };
        const renderTrackerCard = (tracker: Tracker, isPlay: boolean) => {
          // Selection mode only applies to regular cards. Play cards
          // keep their own keep / delete buttons so the user can
          // promote-or-delete them one at a time.
          const inSelectMode = selectionMode && !isPlay;
          const isSelected = selectedTrackerIds.has(tracker.id);
          return (
            <div
              key={tracker.id}
              role="button"
              tabIndex={0}
              onClick={() => {
                if (inSelectMode) toggleTrackerSelection(tracker.id);
                else handleOpenTrackerDetails(tracker);
              }}
              onKeyDown={(e) => {
                if (e.key !== "Enter" && e.key !== " ") return;
                e.preventDefault();
                if (inSelectMode) toggleTrackerSelection(tracker.id);
                else handleOpenTrackerDetails(tracker);
              }}
              className={cn(
                "surface flex items-center gap-3 rounded-[20px] pl-4 pr-3 min-h-[60px] py-3 cursor-pointer active:scale-[0.99] transition-transform",
                inSelectMode && isSelected && "pick-on",
              )}
            >
              <span className="flex-1 min-w-0 text-ms-main font-semibold leading-snug">
                {/* the question as its card asks it (her notes, Nov 3 2026) */}
                {cardQuestion(tracker)}
              </span>
              {inSelectMode ? (
                <span
                  className={cn("tick transition-colors", isSelected && "is-on")}
                >
                  {isSelected && <Check className="h-4 w-4" strokeWidth={3} />}
                </span>
              ) : isPlay ? (
                <span className="flex items-center gap-1.5">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      promotePlayTracker(tracker);
                    }}
                    aria-label={t("today.keepPlayCard")}
                    className="icon-dot h-10 w-10"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      // Direct delete: throwaway play cards; the "Undo" line is the safety net.
                      deletePlayCard(tracker);
                    }}
                    aria-label={t("today.deletePlayCard")}
                    className="h-10 w-10 rounded-full bg-destructive/10 text-destructive flex items-center justify-center"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </span>
              ) : (
                <ChevronRight className="h-5 w-5 text-muted-foreground/60 flex-shrink-0" />
              )}
            </div>
          );
        };

        const listShown = view === "questions" || listOpen || selectionMode;
        return (
          <>
            {/* "My questions": the list is folded by default (1.8.0) so
                Today is just the count and tonight's button. Opening it
                shows the old list (drag, edit, bulk) plus Add question. */}
            {view === "questions" && onBack && (
              <button type="button" onClick={onBack} className="-mb-3 -ml-1 inline-flex h-10 items-center gap-1 text-ms-main font-semibold text-[hsl(var(--coin-teal))]">
                <ChevronLeft className="h-5 w-5" strokeWidth={2.4} /> {t("common.back")}
              </button>
            )}
            {regularTrackers.length + playTrackers.length > 0 && (
              <div className="space-y-4 pt-1">
                <h2 className="text-ms-title font-bold leading-tight tracking-tight">
                  {t("today.myQuestions")} <span className="font-semibold text-muted-foreground tabular-nums">{regularTrackers.length + playTrackers.length}</span>
                </h2>
                {/* Adding says its name in words, right under the title (her note, Dec 19 2026: a bare "+" did not read
                    as "add a question"; the island and the suggestions were the only ways she found) */}
                <button
                  type="button"
                  data-coachmark="add-button"
                  onClick={() => {
                    haptics.tap();
                    markTrackerAdded();
                    setAddTrackerModalOpen(true);
                  }}
                  className="raised-btn is-small w-full justify-center"
                >
                  <Plus className="h-5 w-5" strokeWidth={2.6} /> {t("today.addNew")}
                </button>
              </div>
            )}
            {undoRow}
            {/* The daily reminder lives here now, not under the path. It answers
                in place (no pop-ups, Nov 10 2026): why it couldn't turn on, or
                "Reminder on · 20:00" for a moment before it goes. */}
            {/* not in My questions (her note, Nov 14 2026: the reminder is in Settings, "Evening reminder") */}
            {view !== "questions" && ((!notifsEnabled && !notifBannerDismissed && regularTrackers.length > 0) || notifJustOn) && (
              <div data-notif-card className="surface rounded-[20px] pl-4 pr-2 py-2.5 animate-fade-in">
                <div className="flex min-h-9 items-center gap-3">
                  {notifJustOn
                    ? <Check className="h-5 w-5 text-[hsl(var(--coin-teal))] flex-shrink-0" strokeWidth={2.6} />
                    : <Bell className="h-5 w-5 text-primary flex-shrink-0" strokeWidth={1.75} />}
                  <p className="flex-1 min-w-0 text-ms-main font-semibold leading-snug">
                    {notifJustOn ? t("today.reminderOnAt", { time: notifJustOn }) : t("today.notifBannerShort")}
                  </p>
                  {!notifJustOn && (
                    <>
                      <Button size="sm" onClick={handleEnableNotifs} className="rounded-full h-9 px-4 text-ms-main font-semibold">
                        {t("today.notifBannerEnable")}
                      </Button>
                      <button onClick={handleDismissNotifBanner} aria-label={t("today.notifBannerDismiss")}
                        className="h-9 w-9 rounded-full flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors">
                        <X className="h-4 w-4" />
                      </button>
                    </>
                  )}
                </div>
                {notifErr && !notifJustOn && (
                  <p data-notif-error className="mt-1.5 pl-8 pr-2 pb-1 text-ms-main font-medium leading-snug text-destructive">{notifErr}</p>
                )}
                {notifErr && notifDenied && !notifJustOn && (
                  <button type="button" data-open-phone-settings onClick={() => void openPhoneSettings("today")}
                    className="ml-8 h-9 text-ms-main font-bold text-primary">{t("onb7.openSettings")}</button>
                )}
              </div>
            )}
            {listShown && regularTrackers.length > 0 && (
              <div data-coachmark="cards-list" className="space-y-3 animate-fade-in">
                {/* Selection-mode header. When OFF, show a small "Изменить"
                    action so the user can enter bulk-edit mode. When ON,
                    show selected count + Cancel + Delete (N).
                    Hidden when there's only 1 regular tracker — bulk
                    select is overkill for a single item. */}
                {regularTrackers.length > 1 && (
                  <div className="flex items-center justify-between -mb-1">
                    {selectionMode ? (
                      <>
                        <p className="text-ms-small text-muted-foreground">
                          {selectedTrackerIds.size === 0
                            ? t("today.selectionModeHint")
                            : t("today.selectionCount", { count: selectedTrackerIds.size })}
                        </p>
                        <div className="flex items-center gap-1.5">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={exitSelectionMode}
                            className="text-ms-small rounded-full h-7 px-3"
                          >
                            {t("common.cancel")}
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={handleBulkDelete}
                            disabled={selectedTrackerIds.size === 0}
                            className="text-ms-small rounded-full h-7 px-3 text-destructive hover:bg-destructive/10 disabled:text-muted-foreground"
                          >
                            <Trash2 className="h-3 w-3 mr-1" />
                            {selectedTrackerIds.size > 0
                              ? t("today.bulkDeleteAction", { count: selectedTrackerIds.size })
                              : t("today.bulkDeleteEmpty")}
                          </Button>
                        </div>
                      </>
                    ) : (
                      <>
                        <span />
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setSelectionMode(true)}
                          className="text-ms-main rounded-full h-9 px-3 text-muted-foreground hover:text-foreground"
                        >
                          {t("today.editCards")}
                        </Button>
                      </>
                    )}
                  </div>
                )}
                {/* Plain list — swipe-reveal removed. Per-card
                    Archive / Delete actions now live inside
                    TrackerDetails (opens on card tap). Bulk
                    Archive / Delete are still available via the
                    "Изменить" button above (selection mode).
                    Drag-to-reorder via the small grip handle on the
                    left of each row (added back in 1.7.6). */}
                <DndContext
                  sensors={sensors}
                  collisionDetection={closestCenter}
                  onDragEnd={handleDragEnd}
                >
                  <SortableContext
                    items={regularTrackers.map((t) => t.id)}
                    strategy={verticalListSortingStrategy}
                  >
                    <div className="space-y-2">
                      {regularTrackers.map((tracker) => (
                        <SortableTrackerRow key={tracker.id} tracker={tracker} showHandle={selectionMode}>
                          {renderTrackerCard(tracker, false)}
                        </SortableTrackerRow>
                      ))}
                    </div>
                  </SortableContext>
                </DndContext>
              </div>
            )}

            {listShown && playTrackers.length > 0 && (
              <div id="play-round-section" className="space-y-3 animate-fade-in scroll-mt-20">
                <div className="space-y-3">
                  <div>
                    <p className="text-ms-small uppercase tracking-wider text-muted-foreground font-medium">
                      🎲 {t("today.playRoundSection")}
                    </p>
                    <p className="text-ms-small text-muted-foreground/70 mt-0.5">
                      {t("today.playRoundHint")}
                    </p>
                  </div>
                  {/* Two bulk actions side-by-side — symmetric so the
                      "Keep all" path feels just as available as the
                      "Clear all" path. Pill buttons match the visual
                      weight of the row above. */}
                  <div className="flex items-center gap-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => keepAllPlayCards()}
                      className="flex-1 text-ms-small rounded-full h-8 bg-balanced/10 text-balanced hover:bg-balanced/20 hover:text-balanced"
                    >
                      <Check className="h-3.5 w-3.5 mr-1" />
                      {t("today.keepAllPlay")}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => deleteAllPlayCards()}
                      className="flex-1 text-ms-small rounded-full h-8 text-destructive hover:text-destructive hover:bg-destructive/10"
                    >
                      <Trash2 className="h-3.5 w-3.5 mr-1" />
                      {t("today.deleteAllPlay")}
                    </Button>
                  </div>
                </div>
                <div className="space-y-2">
                  {playTrackers.map((tracker) => renderTrackerCard(tracker, true))}
                </div>
              </div>
            )}
            {regularTrackers.length + playTrackers.length === 0 && (
              <Button
                variant="outline"
                onClick={() => {
                  markTrackerAdded();
                  setAddTrackerModalOpen(true);
                }}
                className="w-full h-[52px] rounded-full text-ms-main font-semibold bg-transparent border-foreground/20"
              >
                <Plus className="h-5 w-5 mr-1.5" />
                {t("today.addNew")}
              </Button>
            )}
          </>
        );
      })()}
      
      <DuplicateTrackerDialog
        open={duplicateDialogOpen}
        onClose={() => setDuplicateDialogOpen(false)}
        existingTracker={duplicateTracker}
        isArchived={duplicateIsArchived}
        onOpenExisting={handleOpenExisting}
        onCreateAnyway={handleCreateAnyway}
        onRestoreFromArchive={async () => {
          if (duplicateTracker) {
            await restoreFromArchive(duplicateTracker.id);
          }
          setDuplicateDialogOpen(false);
          setPendingTracker(null);
          setDuplicateTracker(null);
          setDuplicateIsArchived(false);
        }}
      />

      {/* Bottom Sheet for Tracker Details. Header is now minimal —
          stats, advice and management actions live inside the body so
          the user sees everything important without scrolling and
          doesn't have to hit a tiny icon at the top. */}
      <BottomSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        className="h-auto max-h-[80vh]"
        ariaTitle={selectedTrackerForDetails ? localizeTrackerTitle(selectedTrackerForDetails.title) : "Tracker details"}
      >
        {/* Body opts out of vaul drag so internal scroll is unimpeded.
            Dismiss-by-drag still works from the pill / top region. */}
        <div className="flex-1 overflow-y-auto">
          {selectedTrackerForDetails && (
            <div className="mt-2">
              <TrackerDetails
                tracker={selectedTrackerForDetails}
                trackers={trackers}
                currentIndex={selectedTrackerIndex}
                onNavigateTracker={handleNavigateTracker}
                selectedDate={selectedDate}
                onDateSelect={setSelectedDate}
                onEdit={() => setSettingsModalOpen(true)}
                onArchive={handleArchiveTracker}
                onDelete={() => {
                  setTrackerToDelete(selectedTrackerForDetails);
                  setDeleteDialogOpen(true);
                }}
                onAll={() => {
                  // the page of this question lives on the World (MapTab opens it when it comes up)
                  const id = selectedTrackerForDetails.id;
                  setSheetOpen(false);
                  try { sessionStorage.setItem("memap_open_thing", id); } catch { /* the World opens plain */ }
                  window.setTimeout(() => window.dispatchEvent(new CustomEvent("memap-switch-tab", { detail: { tab: "patterns" } })), 200);
                }}
              />
            </div>
          )}
        </div>
      </BottomSheet>

      {/* Tracker Settings Modal */}
      {selectedTrackerForDetails && (
        <TrackerSettingsModal
          open={settingsModalOpen}
          onClose={() => setSettingsModalOpen(false)}
          tracker={selectedTrackerForDetails}
          onSave={handleUpdateTracker}
          plain
        />
      )}

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("today.deleteConfirmTitle", { title: trackerToDelete ? localizeTrackerTitle(trackerToDelete.title) : "" })}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("today.deleteConfirmDesc")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteTracker} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              {t("common.delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Add Tracker Modal */}
      <AddTrackerModal
        open={addTrackerModalOpen}
        onClose={() => setAddTrackerModalOpen(false)}
        onTrackerAdded={loadData}
        onNavigateToTracker={(tracker) => {
          handleOpenTrackerDetails(tracker);
        }}
      />

    </div>
  );
};

// Sortable wrapper for SwipeableTrackerCard
interface SortableSwipeCardProps {
  tracker: Tracker;
  selectedDateEntry: TrackerEntry | undefined;
  onAnswer: (trackerId: string, value: boolean) => void;
  onOpenDetails: (tracker: Tracker) => void;
  onDelete?: (tracker: Tracker) => void;
}

// Lightweight sortable wrapper for the plain (non-swipe) tracker row on the
// Cards home. Renders a small grip handle on the left plus whatever card
// JSX is passed as children — keeps the current tap-to-open behaviour on
// the card body and adds only drag-to-reorder via the handle.
//
// Restored in 1.7.6 after a user wrote in saying they couldn't rearrange
// their questions. The dnd-kit infra was already in place (see handleDragEnd
// and the sensors below); the plain render just wasn't wired to it.
const SortableTrackerRow = ({
  tracker,
  children,
  showHandle,
}: {
  tracker: Tracker;
  children: React.ReactNode;
  /** The drag grip shows only in "Edit" mode (1.8.0), so the plain list is just names. */
  showHandle: boolean;
}) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: tracker.id });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : undefined,
    zIndex: isDragging ? 10 : undefined,
    position: "relative",
    // Prevent iOS text-selection + long-press callout while the finger is
    // on the row waiting for drag to activate. Without these, iOS Safari
    // selects the question text and shows the Copy/Look Up popup during
    // the ~8 px activation window, which fights the drag gesture.
    WebkitUserSelect: "none",
    WebkitTouchCallout: "none",
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      className="flex items-stretch gap-1 select-none"
    >
      <div className="flex-1 min-w-0">{children}</div>
      {showHandle && <button
        {...listeners}
        type="button"
        className="touch-none select-none cursor-grab active:cursor-grabbing self-center py-2 px-1 text-muted-foreground/40 hover:text-muted-foreground/80 flex-shrink-0"
        style={{ WebkitTouchCallout: "none", WebkitUserSelect: "none" }}
        aria-label="Drag to reorder"
      >
        <GripVertical className="h-5 w-5" />
      </button>}
    </div>
  );
};

const SortableSwipeCard = ({ tracker, selectedDateEntry, onAnswer, onOpenDetails, onDelete }: SortableSwipeCardProps) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: tracker.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div ref={setNodeRef} style={style} {...attributes}>
      <SwipeableTrackerCard
        tracker={tracker}
        selectedDateEntry={selectedDateEntry}
        onAnswer={onAnswer}
        onOpenDetails={onOpenDetails}
        onDelete={onDelete}
        dragHandleProps={listeners}
        isDragging={isDragging}
      />
    </div>
  );
};

