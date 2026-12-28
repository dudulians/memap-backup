// Period days are marked, not asked (her note, Dec 28 2026: «Каждый раз на вопросы отвечать про это странно. Надо делать
// пометку как-то пользователю»). "Did you have your period today?" came every evening of the month, and a try for period
// days ("drink about 2 litres of water") sent its push every day.
//
// Now: a period calendar (PeriodCalendar.tsx), and a question on Today only around the days it is expected. In between
// MeMap fills the days in itself:
//  - the answers stay what they were, one yes or no a day of the "Period day" question (memap_entries), so the links, My
//    days, the report, the recaps and iCloud read them as before, and a day can still be changed in its own sheet;
//  - while it goes on: "yes" for each day up to the usual length (her own last periods, 5 days before MeMap knows). After
//    that nothing is assumed: the evening asks "Is your period still going?" until it is marked as ended;
//  - the rest of the month: "no" for the days with other answers, for 45 days after the last period day. Later than that
//    a start was probably forgotten, and the days stay unknown;
//  - "period pain", "heavy flow" and the tries for period days are asked, and their pushes come, only on those days.
// Someone who keeps only the calendar is asked nothing at all: Today is the calendar then (calendarOnly). With "period
// pain" beside it and nothing else, the evening still asks: Today would be empty otherwise.
// No statistics here: when someone has a period is nobody else's business.
import type { Tracker, TrackerEntry } from "@/types/tracker";
import { templateIdOf } from "@/lib/answerPhrases";
import { getUiMode } from "@/lib/uiMode";
import { getEntries, getTrackers, saveEntries } from "@/lib/storage";

/** The day marked as the last one ("It ended"), until the next start. */
const ENDED_KEY = "memap_period_ended";
const PERIOD_DAY = "period-day";
/** Questions that only make sense on a period day. */
const FAMILY = new Set([PERIOD_DAY, "period-symptoms", "heavy-flow-day"]);
/** Entries MeMap filled in from the mark: they are no "answered evening" by themselves. */
const AUTO_ID = "period-auto-";
const USUAL = 5;
/** Days without a word after the last known one: then it is over, whatever was not marked. */
const FORGOTTEN_AFTER = 7;
const NO_FOR = 45;

const pad = (n: number) => String(n).padStart(2, "0");
const isoOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const todayIso = () => isoOf(new Date());
const shift = (iso: string, n: number) => isoOf(new Date(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)) + n));
const between = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);
const endedOn = (): string | null => { try { return localStorage.getItem(ENDED_KEY); } catch { return null; } };
const setEnded = (d: string | null) => { try { if (d) localStorage.setItem(ENDED_KEY, d); else localStorage.removeItem(ENDED_KEY); } catch { /* asked in the evening instead */ } };

const live = (tr: Tracker) => !tr.archived && tr.source !== "play" && !tr.id.endsWith("-test");
export const isAutoEntry = (e: Pick<TrackerEntry, "id">) => (e.id ?? "").startsWith(AUTO_ID);
export const inPeriodFamily = (tr?: Tracker | null) => !!tr && live(tr) && FAMILY.has(templateIdOf(tr) ?? "");
/** The "Period day" question, whose answers the mark fills in. */
export const periodQuestion = (trackers: Tracker[]): Tracker | undefined => trackers.find((tr) => live(tr) && templateIdOf(tr) === PERIOD_DAY);
/** Someone tracks something about the period: the mark has a place on Today. */
export const tracksPeriod = (trackers: Tracker[]) => getUiMode() === "new" && trackers.some(inPeriodFamily);
/** Only the calendar, no questions (her ask, Dec 28 2026): the period days are all there is. */
export const calendarOnly = (trackers: Tracker[]) => {
  const on = trackers.filter((tr) => !tr.archived && tr.source !== "play");
  return getUiMode() === "new" && on.length > 0 && on.every((tr) => templateIdOf(tr) === PERIOD_DAY);
};
/** The question that is marked and no longer asked; undefined when the period is all there is to ask about. */
export const markedPeriod = (trackers: Tracker[]): Tracker | undefined => {
  if (getUiMode() !== "new") return undefined;
  const p = periodQuestion(trackers);
  return p && (calendarOnly(trackers) || trackers.some((tr) => live(tr) && !FAMILY.has(templateIdOf(tr) ?? ""))) ? p : undefined;
};
/** The question that says which days are period days, asked or marked: what tries for those days go by. */
export const periodSource = (trackers: Tracker[]): Tracker | undefined => (getUiMode() === "new" ? periodQuestion(trackers) : undefined);
/** Everything the evening asks: all but the marked one. */
export const withoutMarked = (trackers: Tracker[]): Tracker[] => {
  const p = markedPeriod(trackers);
  return p ? trackers.filter((tr) => tr.id !== p.id) : trackers;
};

const answersOf = (p: Tracker, entries: TrackerEntry[], today: string) => {
  const m = new Map<string, boolean>();
  for (const e of entries) if (e.trackerId === p.id && e.date <= today) m.set(e.date, e.value);
  return m;
};
/** Runs of period days, oldest first; one day without an answer doesn't cut a run, a "no" does. */
const runsOf = (vals: Map<string, boolean>): { from: string; to: string }[] => {
  const runs: { from: string; to: string }[] = [];
  for (const d of [...vals].filter(([, v]) => v).map(([k]) => k).sort()) {
    const r = runs[runs.length - 1], gap = r ? between(r.to, d) : 99;
    if (r && (gap === 1 || (gap === 2 && !vals.has(shift(d, -1))))) r.to = d; else runs.push({ from: d, to: d });
  }
  return runs;
};
const usualLength = (runs: { from: string; to: string }[]) => {
  const l = runs.map((r) => between(r.from, r.to) + 1).filter((n) => n >= 2 && n <= 10).slice(-3).sort((a, b) => a - b);
  return l.length ? l[Math.floor(l.length / 2)] : USUAL;
};

export interface PeriodState {
  /** today is a period day (marked, filled in or answered) */
  today: boolean;
  /** started and not marked as ended */
  open: boolean;
  /** first day of the one going on, or of the last one */
  start: string | null;
  /** the last day known to be one */
  last: string | null;
  /** which day of it today is, 1 = the first */
  day: number;
  /** its usual length is over and nobody said it ended: the evening asks */
  ask: boolean;
  usual: number;
}
export const periodState = (trackers: Tracker[], entries: TrackerEntry[], today = todayIso()): PeriodState => {
  const none: PeriodState = { today: false, open: false, start: null, last: null, day: 0, ask: false, usual: USUAL };
  const p = periodQuestion(trackers);
  if (!p) return none;
  const vals = answersOf(p, entries, today), runs = runsOf(vals), run = runs[runs.length - 1];
  if (!run) return none;
  const saidNo = [...vals].some(([d, v]) => !v && d > run.to);
  const open = endedOn() !== run.to && !saidNo && between(run.to, today) <= FORGOTTEN_AFTER;
  const usual = usualLength(open ? runs.slice(0, -1) : runs), day = between(run.from, today) + 1;
  return { today: vals.get(today) === true, open, start: run.from, last: run.to, day, usual, ask: open && day > usual && !vals.has(today) };
};
/** Tonight "Is your period still going?" is one of the questions. */
export const periodAskedTonight = (trackers: Tracker[], entries: TrackerEntry[], today = todayIso()): Tracker | null => {
  const p = markedPeriod(trackers);
  return p && periodState(trackers, entries, today).ask ? p : null;
};
/** The days a push about the period may come: today on, as far as the mark reaches. */
export const periodDaysAhead = (trackers: Tracker[], entries: TrackerEntry[], today = todayIso()): Set<string> => {
  const s = periodState(trackers, entries, today), out = new Set<string>();
  if (s.today) out.add(today);
  if (s.open && s.start) for (let d = today; between(s.start, d) < s.usual; d = shift(d, 1)) out.add(d);
  return out;
};

const auto = (p: Tracker, date: string, value: boolean): TrackerEntry => ({ id: `${AUTO_ID}${date}`, trackerId: p.id, date, value });
/** The days the mark answers, filled in where nothing is saved; an answer given by hand is never touched. Runs on every
 *  save (storage.ts), so the same list comes back when there is nothing to add. */
export const fillPeriodDays = (trackers: Tracker[], entries: TrackerEntry[], today = todayIso()): TrackerEntry[] => {
  const p = markedPeriod(trackers);
  if (!p) return entries;
  const vals = answersOf(p, entries, today), s = periodState(trackers, entries, today);
  if (!s.last || !s.start) return entries;
  const add: TrackerEntry[] = [];
  const put = (d: string, v: boolean) => { if (!vals.has(d)) { vals.set(d, v); add.push(auto(p, d, v)); } };
  // "still going" said after a few days away: the days between are period days too
  const yes = [...vals].filter(([d, v]) => v && between(d, today) <= 2 * FORGOTTEN_AFTER).map(([d]) => d).sort();
  yes.forEach((d, i) => {
    const prev = yes[i - 1], gap = prev ? between(prev, d) : 0;
    if (gap < 2 || gap > FORGOTTEN_AFTER) return;
    const days = Array.from({ length: gap - 1 }, (_, k) => shift(prev, k + 1));
    if (days.every((x) => !vals.has(x))) days.forEach((x) => put(x, true));
  });
  if (s.open) {
    for (let d = shift(s.last, 1); d <= today && between(s.start, d) < s.usual; d = shift(d, 1)) put(d, true);
  } else {
    // forgotten, not ended: the first days after the last known one stay unknown
    const last = s.last, known = endedOn() === last || [...vals].some(([d, v]) => !v && d > last);
    const from = known ? last : shift(last, FORGOTTEN_AFTER), to = shift(last, NO_FOR);
    for (const e of entries) if (e.trackerId !== p.id && e.date > from && e.date <= to && e.date <= today) put(e.date, false);
  }
  return add.length ? [...entries, ...add] : entries;
};

/** Set the period answer of these days; questions asked only on period days lose their answer on a "no" day. */
const write = async (p: Tracker, trackers: Tracker[], entries: TrackerEntry[], set: Map<string, boolean>) => {
  const { askedAfter } = await import("@/lib/pathSteps");
  const { setNoOccasion } = await import("@/lib/experiments");
  const follow = new Set(trackers.filter((tr) => { const a = askedAfter(tr, trackers); return a?.parent.id === p.id && a.yes; }).map((tr) => tr.id));
  const next = entries.filter((e) => {
    if (e.trackerId === p.id) return !set.has(e.date);
    if (set.get(e.date) !== false || !follow.has(e.trackerId)) return true;
    if (e.trackerId.endsWith("-test")) setNoOccasion(e.trackerId, e.date, false);
    return false;
  });
  // saved even when nothing changed: the pushes and Today read the mark again
  await saveEntries([...next, ...[...set].map(([d, v]) => auto(p, d, v))]);
};
const daysOf = (from: string, to: string) => Array.from({ length: Math.max(0, between(from, to) + 1) }, (_, i) => shift(from, i));

/** "Period started", today or a few days ago. */
export const startPeriod = async (from: string, today = todayIso()) => {
  let trackers = await getTrackers(), p = periodQuestion(trackers), fresh = false;
  if (!p) {
    await (await import("@/lib/doors")).ensureTemplates([PERIOD_DAY]);
    trackers = await getTrackers(); p = periodQuestion(trackers); fresh = true;
  }
  if (!p) return;
  const entries = await getEntries(), before = periodState(trackers, entries, shift(from, -1));
  const set = new Map(daysOf(from, today).map((d) => [d, true]));
  // the answered days since the last one, or since the question is there, were without it
  if (!fresh) {
    const own = new Set(entries.filter((e) => e.trackerId === p!.id).map((e) => e.date));
    const made = isoOf(new Date(p.createdAt || Date.now()));
    const since = [shift(from, -NO_FOR), before.last ? shift(before.last, 1) : made].sort()[1];
    if (!before.open) for (const e of entries) if (e.trackerId !== p.id && e.date >= since && e.date < from && !own.has(e.date)) set.set(e.date, false);
  }
  setEnded(null);
  await write(p, trackers, entries, set);
};
/** Days between two starts, before MeMap has seen two of them. */
const CYCLE = 28;
/** Periods as a calendar sees them: a day missed in the middle doesn't make two. */
const periodsOf = (vals: Map<string, boolean>) => runsOf(vals).reduce<{ from: string; to: string }[]>((out, r) => {
  const p = out[out.length - 1];
  if (p && between(p.to, r.from) <= 4) p.to = r.to; else out.push({ ...r });
  return out;
}, []);
export interface CycleInfo {
  /** days between two starts as usual; null before there are two */
  cycle: number | null;
  /** how many days one lasts as usual */
  usual: number;
  /** around when the next one starts; null while one goes on or none is known */
  next: string | null;
}
export const cycleInfo = (trackers: Tracker[], entries: TrackerEntry[], today = todayIso()): CycleInfo => {
  const p = periodQuestion(trackers), runs = p ? periodsOf(answersOf(p, entries, today)) : [], last = runs[runs.length - 1];
  if (!last) return { cycle: null, usual: USUAL, next: null };
  const gaps = runs.slice(1).map((r, i) => between(runs[i].from, r.from)).filter((n) => n >= 15 && n <= 60).slice(-6).sort((a, b) => a - b);
  const cycle = gaps.length ? gaps[Math.floor(gaps.length / 2)] : null, s = periodState(trackers, entries, today);
  const usual = usualLength(s.open ? runs.slice(0, -1) : runs);
  // one not marked for a while: the count goes on to the next
  let next = shift(last.from, cycle ?? CYCLE);
  while (between(next, today) > FORGOTTEN_AFTER) next = shift(next, cycle ?? CYCLE);
  return { cycle, usual, next };
};
/** Around when the next one starts after this first day, for the first start. */
export const firstExpected = (from: string, today = todayIso()) => { let d = shift(from, CYCLE); while (d <= today) d = shift(d, CYCLE); return d; };

const NOT_YET_KEY = "memap_period_notyet";
/** "Not yet": Today is quiet about it today and tomorrow. */
export const notYet = (today = todayIso()) => { try { localStorage.setItem(NOT_YET_KEY, today); } catch { /* asked again, harmless */ } };
/** What Today says about the period. "last": none is marked yet, the way to the calendar, until one is ("I don't remember"
 *  there: quiet for a week). "start": "Did your period start?", from two days before it is expected to a week after.
 *  Nothing on any other day, or while one goes on. */
export const periodPrompt = (trackers: Tracker[], entries: TrackerEntry[], today = todayIso()): "last" | "start" | null => {
  if (!tracksPeriod(trackers)) return null;
  const s = periodState(trackers, entries, today);
  if (s.today || s.open) return null;
  const { next } = cycleInfo(trackers, entries, today);
  let quiet: string | null = null;
  try { quiet = localStorage.getItem(NOT_YET_KEY); } catch { /* asked */ }
  if (quiet && quiet <= today && between(quiet, today) < (next ? 2 : 7)) return null;
  if (!next) return "last";
  return between(today, next) <= 2 ? "start" : null;
};

/** A tap on a day of the calendar. A marked day is taken off; a day next to marked ones joins them; a day on its own is
 *  the first day of a period, and the days after it are filled in up to the usual length, also over an old "no": the
 *  calendar shows which days it took, and the way back is right there. */
export interface PeriodChange { on: boolean; from: string; to: string; undo: () => Promise<void> }
export const togglePeriodDay = async (date: string, today = todayIso()): Promise<PeriodChange | undefined> => {
  if (date > today) return;
  let trackers = await getTrackers(), p = periodQuestion(trackers);
  if (!p) {
    await (await import("@/lib/doors")).ensureTemplates([PERIOD_DAY]);
    trackers = await getTrackers(); p = periodQuestion(trackers);
  }
  if (!p) return;
  const id = p.id, entries = await getEntries(), vals = answersOf(p, entries, today), set = new Map<string, boolean>();
  const was = entries.filter((e) => e.trackerId === id), endedWas = endedOn(), on = !vals.get(date);
  let to = date;
  if (!on) set.set(date, false);
  else {
    set.set(date, true);
    const near = [-2, -1, 1, 2].some((n) => vals.get(shift(date, n)));
    const { usual } = cycleInfo(trackers, entries, today);
    if (!near) for (let i = 1; i < usual; i++) {
      const d = shift(date, i);
      if (d > today || vals.get(d)) break;
      set.set(d, true); to = d;
    }
  }
  const after = new Map([...vals, ...set]), runs = runsOf(after), last = runs[runs.length - 1];
  // the answered days between two periods were without one
  runs.slice(1).forEach((r, i) => {
    if (between(runs[i].to, r.from) > NO_FOR) return;
    for (const e of entries) if (e.trackerId !== id && e.date > runs[i].to && e.date < r.from && !after.has(e.date)) set.set(e.date, false);
  });
  // up to yesterday: maybe it still goes on, the evening asks; a day taken off, or an older one, is over
  setEnded(last && last.to < today && (set.get(date) === false || last.to < shift(today, -1)) ? last.to : null);
  await write(p, trackers, entries, set);
  return { on, from: date, to, undo: async () => { setEnded(endedWas); await saveEntries([...(await getEntries()).filter((e) => e.trackerId !== id), ...was]); } };
};

/** "It ended": its last day. */
export const endPeriod = async (last: string, today = todayIso()) => {
  const trackers = await getTrackers(), p = periodQuestion(trackers);
  if (!p) return;
  const entries = await getEntries(), s = periodState(trackers, entries, today);
  if (!s.start) return;
  setEnded(last);
  await write(p, trackers, entries, new Map([...daysOf(s.start, last).map((d) => [d, true] as const), ...daysOf(shift(last, 1), today).map((d) => [d, false] as const)]));
};
/** A new day, a start of the app, answers from another phone: the days up to now. */
export const settlePeriod = async () => {
  if (getUiMode() !== "new") return;
  const [trackers, entries] = await Promise.all([getTrackers(), getEntries()]);
  if (fillPeriodDays(trackers, entries) !== entries) await saveEntries(entries);
};
