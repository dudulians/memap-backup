// Steps, not evenings (Aurora UX, Nov 2 2026, her words: "меня утомляет 20
// вопросов делать… по топикам в течение дня или по приоритету", "каждый шаг
// разный — разные цвета", "за первый же день несколько шагов, какие-то станут
// зелёными автоматически"). Today's path is a row of different steps: one per
// island (topic, at most 7 questions), the main topic first; on day 1 two
// steps are already done; then one small task. Seven calendar days from the
// path start make a week (since Nov 9 2026; before, seven answered ones). Plan: marketing/aurora-light-ux/MASTERPIECE-PLAN.md (top note).
import { FOLLOW_UPS } from "./bodyTemplates";
import { templateIdOf } from "./answerPhrases";
import { isAutoEntry, markedPeriod, periodAskedTonight, withoutMarked } from "./periodMark";
import { getEntriesNow } from "./storage";
import { Tracker, TrackerEntry, askedOn } from "@/types/tracker";
import { buildIslands, buildRoutes, islandOf, shownLinks, type IslandId } from "@/lib/islands";
import { computeCorrelations } from "@/lib/correlations";
import { linkOf } from "@/lib/islands";
import { pairOf } from "@/lib/findingForms";
import { newLinkState } from "@/lib/newLinks";
import { firstLinkState } from "@/lib/firstLink";
import { grewToday } from "@/lib/globeArt";
import { growSeen } from "@/lib/growMoment";
import { getDoorState, isoLocal } from "@/lib/doors";
import { eveningDates, eveningStreak } from "@/lib/eveningPath";
import { streakDates } from "@/lib/earlierDays";
import { litTrackers } from "@/lib/lighthouses";
import { experimentOver, getExperiments, runningExperiments, scopeOf } from "@/lib/experiments";
import { getHunches, hunchDoneToday, readyHunch } from "@/lib/hunches";
import { track, onbVariant } from "@/lib/analytics";
import { tipForToday } from "@/lib/observeTips";
import { isPlayful } from "@/lib/playful";
import { askedToday, pendingReasons } from "@/lib/reasons";

export const DAYS_PER_WEEK = 7;
/** A week's report needs this many answered evenings in its calendar week; with fewer it's "A quiet week."
 *  (her note, Nov 9 2026: "надо сделать так, чтоб людям было спокойно и хорошо в приложении"). */
export const REPORT_MIN = 3;
/** Answered evenings (countedDays) before the first links can show (was 10 until Dec 24 2026). A link has to be proved now
 *  (linkProof.ts): before two weeks that hardly happens, a strong one takes three to four, so the words say links "can
 *  come" then and promise no day. One number for the push, the week-2 chip and the Links screen (persona walk,
 *  Nov 9 2026: "10 of 14 days with answers" on Links while the push said "first links in about 1 evening"). */
export const LINKS_AT = 14;
const MAX_PER_STEP = 7;
/** Up to this many questions stay one step on the path. It was 10 (Nov 8 2026); 7 since Nov 14 2026, her note:
 *  «меня бесит 17 вопросов заполнять подряд.. надо делить в тудей». No step asks more than 7 in a row. */
const ONE_STEP_UP_TO = 7;
/** Steps besides the questions, a day, most important first (Nov 8 2026). */
const MAX_EXTRAS = 3;
const EXTRA_ORDER: Step["kind"][] = ["report", "test", "act", "link", "why", "task", "game", "tip"];
/** From this hour today's questions are for now; before it they wait for the evening. */
export const EVENING_AT = 17;
/** A topic with fewer questions joins the mixed step: no one-question steps. */
const MIN_PER_STEP = 3;

export type TaskId = "note" | "calendar" | "ownQuestion" | "chart" | "map" | "newIsland" | "experiment";
/** Week 1 teaches the app; later weeks open new islands, after her own. The
 *  calendar and the chart are shown by the "discover" steps now (Nov 5 2026). */
// "Open your world" is gone (Nov 15 2026): the World tab glows by itself when it is time
// the first week leads: add a question, then try one change, then a note (Nov 15 2026; the guess is a daily step)
const TASKS_WEEK1: TaskId[] = ["ownQuestion", "experiment", "note"];

/** "Look around" after the first questions: a tour of the real pages
 *  (src/components/AppTour.tsx). It replaced three pop-up cards (links, days,
 *  weeks), her note Nov 5 2026: "надо показать, где конкретно это лежит". */
export type DiscoverId = "tour";
const DISCOVER: DiscoverId[] = ["tour"];
const DISCOVER_KEY = "memap_discover_seen";
const readDiscover = (): Partial<Record<DiscoverId, string>> => {
  try { return JSON.parse(localStorage.getItem(DISCOVER_KEY) || "{}"); } catch { return {}; }
};
/** She went through one (its "Next"): done today, gone from tomorrow. */
export const markDiscovered = (d: DiscoverId) => {
  const s = readDiscover();
  if (s[d]) return;
  try { localStorage.setItem(DISCOVER_KEY, JSON.stringify({ ...s, [d]: isoLocal(new Date()) })); } catch { /* shows again, harmless */ }
};
// Week 2 on: test one change (her "провёл эксперимент — сад"), then a new island.
const TASKS_LATER: TaskId[] = ["experiment", "newIsland"];

export interface Step {
  id: string;
  /** "fill": a missed day (yesterday or the day before) to answer first */
  /** a fill drawn on the path itself (day 1 before the evening: yesterday's questions) */
  onPath?: boolean;
  /** "game": the day's hunch (src/components/HunchGame.tsx; was "Guess") */
  /** "act": a rule she set was reached: time for her plan (lighthouses) */
  /** "test": her week of trying one change is over: see how it went */
  /** "unload": the calm bubble game, any time (src/components/UnloadGame.tsx) */
  /** "discover": what the app will show her, with an example (src/components/DiscoverSheet.tsx) */
  /** "link": her first link was found today: see it happen on her map (src/components/LinkMoment.tsx) */
  /** "why": add reasons to the last days' fights or headaches, skippable (src/lib/reasons.ts, src/components/ReasonSheet.tsx) */
  kind: "auto" | "fill" | "questions" | "task" | "game" | "act" | "test" | "unload" | "grew" | "discover" | "link" | "report" | "tip" | "why";
  /** the day onboarding was done, before the evening: today's questions wait at the end of the path (Nov 8 2026) */
  tonight?: boolean;
  /** today's questions before the evening on any other day: first, as always, marked "you can change them tonight"
   *  (her note, Dec 6 2026) */
  early?: boolean;
  /** "Worth watching": today's tip */
  tipId?: string;
  discover?: DiscoverId;
  /** grew: the stage the island reached today */
  stage?: number;
  /** grew: every island that grew today (one light for all of them) */
  grew?: { island: IslandId; stage: number }[];
  /** fill: the day */
  date?: string;
  /** task: skipped for today */
  skipped?: boolean;
  auto?: "topic" | "firstAnswer" | "start";
  /** link:new: the link's two answers, so the step can say what goes with what (Nov 15 2026) */
  sides?: { first: string; firstYes: boolean; second: string; secondYes: boolean };
  /** the topic; none for a mixed step */
  island?: IslandId;
  /** "all" = every question fits one step; "rest" = the small topics together */
  mixed?: "all" | "rest";
  /** 1-based part and parts, when an island has more than 7 questions */
  part?: [number, number];
  /** questions of a newly added island */
  fresh?: boolean;
  /** "New questions": the ones added today after the day's own set, one step at the boat */
  added?: boolean;
  trackerIds: string[];
  task?: TaskId;
  /** questions of this step answered today */
  answered: number;
  done: boolean;
}

/** A finished calendar week of the path. */
export interface PathWeek {
  /** its seven calendar days, oldest first */
  dates: string[];
  /** the ones with an answered evening */
  answered: string[];
  /** fewer than REPORT_MIN answered evenings: "A quiet week.", no report */
  quiet: boolean;
}

export interface PathModel {
  /** the day the path began: in its first week the days before it aren't on the path (weeks run Monday to Sunday) */
  start: string;
  /** counted days before the path started: an old user's history (earlier days added from paper are not in it) */
  prior: number;
  /** finished calendar weeks before this one, oldest first */
  pastWeeks: PathWeek[];
  /** 0-based calendar week since the path start */
  week: number;
  /** this week's seven calendar days, oldest first */
  weekDates: string[];
  /** today's place in this week, 0–6 */
  dayInWeek: number;
  /** counted (answered) days of this week before today, oldest first */
  pastInWeek: string[];
  todayCounted: boolean;
  /** today is the week's last day, answered, and the week has its report (REPORT_MIN evenings) */
  weekComplete: boolean;
  /** evenings until this week's report (tonight included while it isn't answered); null when it's ready or can't come */
  reportIn: number | null;
  /** this week can no longer reach REPORT_MIN answered evenings: "A quiet week." */
  quietWeek: boolean;
  /** the last 7 days before today, on/after the path start, with no answered evening (oldest first) */
  missedDays: string[];
  totalDays: number;
  /** answered evenings without the earlier days added later from paper (src/lib/earlierDays.ts): for what waits for
   *  evenings lived with MeMap (the games question after the 10th, the first days' tips) */
  ownDays: number;
  /** days in a row, ending today or yesterday */
  streak: number;
  steps: Step[];
  /** the step to do next (first not done), or -1 when today is all done */
  current: number;
  /** questions left today, all steps together */
  leftToday: number;
}

const ISLAND_ORDER: IslandId[] = ["me", "love", "kids", "health", "body", "pet", "parents", "work", "world", "mine", "other"];

// a night test's question from its second evening (askedOn, Nov 10 2026)
export const activeQuestions = (trackers: Tracker[]) => { const today = isoLocal(new Date()); return trackers.filter((t) => !t.archived && t.source !== "play" && askedOn(t, today)); };

/** The ones the evening asks: period days are marked instead (periodMark.ts, Dec 28 2026). */
export const askedQuestions = (trackers: Tracker[]) => withoutMarked(activeQuestions(trackers));

export interface QuestionGroup {
  island?: IslandId;
  /** a newly added island: its own step even when small (her: "когда отвечать — не пойму") */
  fresh?: boolean;
  mixed?: "all" | "rest";
  part: [number, number];
  ids: string[];
}

/** Questions in steps: one per island (split above 7), the door's island
 *  first with the door question on top, then the biggest islands. Islands
 *  under 3 questions share one mixed step; 7 or fewer questions in all make
 *  a single step. */
export const questionGroups = (trackers: Tracker[], opts: { together?: boolean; upTo?: number } = {}): QuestionGroup[] =>
  followUpsWithParents(groupQuestions(trackers, opts), activeQuestions(trackers));

const groupQuestions = (trackers: Tracker[], opts: { together?: boolean; upTo?: number } = {}): QuestionGroup[] => {
  const act = askedQuestions(trackers);
  const door = getDoorState();
  const byIsland = new Map<IslandId, Tracker[]>();
  for (const t of act) {
    const k = islandOf(t);
    if (!byIsland.has(k)) byIsland.set(k, []);
    byIsland.get(k)!.push(t);
  }
  const doorTracker = door ? act.find((t) => t.id === door.trackerId) : undefined;
  const first = doorTracker ? islandOf(doorTracker) : null;
  const order = [...byIsland.entries()].sort(([a, la], [b, lb]) =>
    a === first ? -1 : b === first ? 1 : lb.length - la.length || ISLAND_ORDER.indexOf(a) - ISLAND_ORDER.indexOf(b),
  );
  const doorFirst = (list: Tracker[]) =>
    [...list].sort((a, b) => (a.id === door?.trackerId ? -1 : b.id === door?.trackerId ? 1 : 0) || (a.sortIndex ?? 0) - (b.sortIndex ?? 0));

  if (act.length === 0) return [];

  // The first week: all her questions in one step (her note, Nov 5 2026: "слишком
  // много нажимать… по одному вопросу на тему"; topics come once she's settled in).
  // Up to 14 in one go, more in two halves.
  if (opts.together) {
    const all = doorFirst(act).map((t) => t.id);
    // it was up to 14 in one go; since Nov 14 2026 no more than 7 in a row (her note: 17 in a row is too many):
    // 8 make 4 + 4, 17 make 6 + 6 + 5, each a short step of its own on Today
    const parts = Math.ceil(all.length / MAX_PER_STEP), size = Math.ceil(all.length / parts);
    return Array.from({ length: parts }, (_, p) => ({ mixed: "all" as const, part: [p + 1, parts] as [number, number], ids: all.slice(p * size, (p + 1) * size) }));
  }

  // An island added after the first days (all its questions newer than the
  // first ones, within two weeks) keeps its own step, so its questions are
  // easy to find on the path (her note: "когда на них отвечать — не пойму").
  const day = (t: Tracker) => (t.createdAt ?? "").slice(0, 10);
  const firstDay = act.map(day).filter(Boolean).sort()[0] ?? "";
  const twoWeeks = isoLocal(new Date(Date.now() - 14 * 86_400_000));
  const isFresh = (list: Tracker[]) => list.every((t) => day(t) > firstDay && day(t) >= twoWeeks);

  // the path keeps up to 10 questions in one step (Nov 8 2026); counting days keeps the old groups
  if (act.length <= (opts.upTo ?? MAX_PER_STEP)) {
    const fresh = order.filter(([, l]) => isFresh(l));
    const rest = order.filter(([, l]) => !isFresh(l));
    const groups: QuestionGroup[] = [];
    if (rest.length > 0) {
      const one = rest.length === 1;
      groups.push({ island: one ? rest[0][0] : undefined, mixed: one ? undefined : "all", part: [1, 1], ids: doorFirst(rest.flatMap(([, l]) => l)).map((t) => t.id) });
    }
    for (const [island, l] of fresh) groups.push({ island, part: [1, 1], ids: doorFirst(l).map((t) => t.id), fresh: true });
    return groups;
  }

  const out: QuestionGroup[] = [];
  const small: Tracker[] = [];
  let restAt = -1; // the mixed step sits where its first (most important) topic was
  for (const [island, list] of order) {
    if (list.length < MIN_PER_STEP && !isFresh(list)) {
      if (restAt < 0) restAt = out.length;
      small.push(...list);
      continue;
    }
    const sorted = doorFirst(list);
    const parts = Math.ceil(sorted.length / MAX_PER_STEP);
    const size = Math.ceil(sorted.length / parts);
    for (let p = 0; p < parts; p++) {
      out.push({ island, part: [p + 1, parts], ids: sorted.slice(p * size, (p + 1) * size).map((t) => t.id), fresh: isFresh(list) || undefined });
    }
  }
  if (small.length > 0) {
    const rest = doorFirst(small);
    const parts = Math.ceil(rest.length / MAX_PER_STEP);
    const size = Math.ceil(rest.length / parts);
    const groups: QuestionGroup[] = [];
    for (let p = 0; p < parts; p++) groups.push({ mixed: "rest", part: [p + 1, parts], ids: rest.slice(p * size, (p + 1) * size).map((t) => t.id) });
    out.splice(restAt, 0, ...groups);
  }
  return out;
};

/** A past day's questions in short parts that follow one another (her notes: Nov 14 2026 "17 in a row is too many" and the
 *  rest of that day must not stay empty; Dec 13 2026: the swipe filled 4 of 15 and the rest had to be tapped one by one):
 *  up to 7 in a part, evenly (15 make 5 + 5 + 5), answered ones included, so the parts stay the same while she fills them. */
export const dayParts = (trackers: Tracker[], date: string): string[][] => {
  const asked = new Set(trackers.filter((t) => askedOn(t, date)).map((t) => t.id));
  // what waits on a period day isn't asked for a day without the mark (periodMark.ts)
  const p = markedPeriod(trackers);
  const off = !!p && !getEntriesNow().some((e) => e.trackerId === p.id && e.date === date && e.value === true);
  const waits = new Set(off ? trackers.filter((t) => askedAfter(t, trackers)?.parent.id === p.id).map((t) => t.id) : []);
  const all = questionGroups(trackers, { together: true }).flatMap((g) => g.ids).filter((id) => asked.has(id) && !waits.has(id));
  if (!all.length) return [];
  const parts = Math.ceil(all.length / MAX_PER_STEP), size = Math.ceil(all.length / parts);
  return Array.from({ length: parts }, (_, p) => all.slice(p * size, (p + 1) * size)).filter((p) => p.length > 0);
};

/** Days that count (ascending, up to today): a whole topic step answered
 *  with at least two answers that day (one answer logged in the moment
 *  isn't a day), or half of all questions (the old evening rule, so old
 *  days still count). A question added later never undoes the days before
 *  it: they are counted by the questions that were there (Dec 24 2026: one
 *  question for three days, a second one added, and "3 of 10 evenings"
 *  fell to 0). */
export const countedDays = (trackers: Tracker[], entries: TrackerEntry[], today = isoLocal(new Date())): string[] => {
  const groups = questionGroups(trackers);
  const ids = new Set(askedQuestions(trackers).map((t) => t.id));
  // the marked period question: never missing from a day; an answer given to it when it was still asked counts as one
  const marked = markedPeriod(trackers)?.id, onPeriod = new Map<string, unknown>(), asked = new Set<string>();
  const byDay = new Map<string, Map<string, unknown>>();
  for (const e of entries) {
    if (e.trackerId === marked) { onPeriod.set(e.date, e.value); if (!isAutoEntry(e)) asked.add(e.date); }
    if (!ids.has(e.trackerId) || e.date > today) continue;
    if (!byDay.has(e.date)) byDay.set(e.date, new Map());
    byDay.get(e.date)!.set(e.trackerId, e.value);
  }
  const old = new Set(eveningDates(trackers, entries, today));
  // a follow-up that wasn't needed that day ("On period days: …" on another day) is no gap in its step
  const follow = new Set(trackers.filter((t) => askedAfter(t, trackers)).map((t) => t.id));
  // since when each question is there: made that day, or answered for an earlier one
  const made = new Map<string, string>(), answered = new Map<string, string>();
  for (const t of trackers) if (ids.has(t.id) && t.createdAt) made.set(t.id, isoLocal(new Date(t.createdAt)));
  for (const [d, got] of byDay) for (const id of got.keys()) if (d < (answered.get(id) ?? "9999")) answered.set(id, d);
  const first = [...made.values()].sort()[0] ?? "";
  const beforeTheRest = (d: string, got: Map<string, unknown>) => {
    // one added in the evening, after that day's answers, isn't a gap in that day either
    const there = [...ids].filter((id) => { const m = made.get(id) ?? ""; return m <= first ? m <= d || (answered.get(id) ?? "9999") <= d : m < d || (answered.get(id) ?? "9999") <= d; }).length;
    return there < ids.size && got.size >= Math.min(2, there) && got.size * 2 >= there;
  };
  const done = (id: string, got: Map<string, unknown>, d: string) => got.has(id) || (follow.has(id) && followUpNotNeeded(trackers.find((t) => t.id === id)!, trackers, (p) => got.get(p) ?? (p === marked ? onPeriod.get(d) : undefined)));
  return [...byDay.entries()]
    .filter(([d, got]) => old.has(d) || beforeTheRest(d, got) || (got.size + (asked.has(d) ? 1 : 0) >= Math.min(2, ids.size) && groups.some((g) => g.ids.some((id) => got.has(id)) && g.ids.every((id) => done(id, got, d)))))
    .map(([d]) => d)
    .sort();
};

// --- Tasks ------------------------------------------------------------------
// What each task needs: a flag set when she opens the thing (calendar,
// chart, map), a note written, or one more question / island than when the
// task first showed up. Stored per install; nothing about answers.

const TASKS_KEY = "memap_path_tasks";
type TaskRecord = { shown?: string; done?: string; base?: number; skipped?: string };
type TaskStore = Partial<Record<TaskId, TaskRecord>>;

const readTasks = (): TaskStore => {
  try {
    return JSON.parse(localStorage.getItem(TASKS_KEY) || "{}") as TaskStore;
  } catch {
    return {};
  }
};
const writeTasks = (s: TaskStore) => {
  try {
    localStorage.setItem(TASKS_KEY, JSON.stringify(s));
  } catch {
    /* not fatal: the task just shows again */
  }
};

/** Not today (her note: "нужно иметь возможность скипнуть"): today shows it
 *  as skipped; it comes back after the other tasks. */
export const skipTask = (task: TaskId) => {
  const s = readTasks();
  s[task] = { ...s[task], skipped: isoLocal(new Date()) };
  writeTasks(s);
};
/** Changed her mind after "Not today" (Nov 12 2026): the task is open again. */
export const unskipTask = (task: TaskId) => {
  const s = readTasks();
  if (!s[task]?.skipped) return;
  const { skipped: _gone, ...rest } = s[task]!;
  s[task] = rest;
  writeTasks(s);
};

const ACT_KEY = "memap_act_seen";
/** She looked at her lit rules today. */
/** The day When to act was last opened, and the rules she has seen lit (persona walk, Nov 9 2026: "3 rules are
 *  reached" every evening, the same three). An old value is just the date. */
const readAct = (): { date: string; ids: string[] } => {
  try { const v = localStorage.getItem(ACT_KEY) ?? ""; return v.startsWith("{") ? JSON.parse(v) : { date: v, ids: [] }; } catch { return { date: "", ids: [] }; }
};
export const markActSeen = (ids: string[] = []) => {
  try { const prev = readAct(); localStorage.setItem(ACT_KEY, JSON.stringify({ date: isoLocal(new Date()), ids: [...new Set([...prev.ids, ...ids])] })); } catch { /* shows again, harmless */ }
};
const actSeenToday = () => {
  try { return readAct().date === isoLocal(new Date()); } catch { return false; }
};

const UNLOAD_KEY = "memap_unload_played";
/** "Unload your mind" was played today (it stays open to play again). */
/** The missed day she began filling from the path: its other short steps keep coming (Nov 14 2026). */
const FILL_DAY = "memap_fill_day";
export const markFillDay = (iso: string) => { try { localStorage.setItem(FILL_DAY, iso); } catch { /* ignore */ } };
const fillDay = (): string | null => { try { return localStorage.getItem(FILL_DAY); } catch { return null; } };
export const unloadPlayedToday = () => {
  try { return localStorage.getItem(UNLOAD_KEY) === isoLocal(new Date()); } catch { return false; }
};
export const markUnloadPlayed = () => {
  const today = isoLocal(new Date());
  try {
    localStorage.setItem(UNLOAD_KEY, today);
    // the days she played, for the lavender treasure (7 days)
    const days = JSON.parse(localStorage.getItem(UNLOAD_DAYS) || "[]") as string[];
    if (!days.includes(today)) { localStorage.setItem(UNLOAD_DAYS, JSON.stringify([...days, today].slice(-60))); track("unload_played", { days: days.length + 1 }); }
  } catch { /* plays again, harmless */ }
};
const UNLOAD_DAYS = "memap_unload_days";
/** Days she popped bubbles ("Unload your mind"). */
export const unloadDays = (): number => {
  try { return (JSON.parse(localStorage.getItem(UNLOAD_DAYS) || "[]") as string[]).length; } catch { return 0; }
};


/** Mark a task done today (she opened the calendar, the chart, the map). */
export const markTaskDone = (task: TaskId) => {
  const s = readTasks();
  if (s[task]?.done) return;
  s[task] = { ...s[task], done: isoLocal(new Date()) };
  writeTasks(s);
};

const islandCount = (trackers: Tracker[]) => new Set(activeQuestions(trackers).map(islandOf)).size;

/** Settle task records against what's true now: count notes and new
 *  questions/islands as done, remember the baseline when a task first shows. */
export const syncTasks = (trackers: Tracker[], noteDays: string[], week: number): void => {
  const s = readTasks();
  const today = isoLocal(new Date());
  let changed = false;
  const list = week === 0 ? TASKS_WEEK1 : [...TASKS_WEEK1, ...TASKS_LATER];
  for (const task of list) {
    const r: TaskRecord = s[task] ?? {};
    if (r.done) continue;
    if (task === "note" && noteDays.length > 0) {
      r.done = noteDays[noteDays.length - 1];
    } else if (task === "experiment" && getExperiments().length > 0) {
      r.done = getExperiments()[0].start;
    } else if (task === "ownQuestion" || task === "newIsland") {
      const now = task === "ownQuestion" ? activeQuestions(trackers).length : islandCount(trackers);
      if (r.base === undefined) r.base = now;
      else if (now > r.base) r.done = today;
    }
    if (!r.shown) r.shown = today;
    s[task] = r;
    changed = true;
  }
  if (changed) writeTasks(s);
};

/** Today's task: the first one not done before today (one done today stays
 *  visible as a done step). Week 1 teaches the app; later weeks add islands. */
const taskForToday = (week: number, today: string, only?: TaskId): { task: TaskId; done: boolean; skipped?: boolean } | null => {
  const s = readTasks();
  const list = only ? [only] : week === 0 ? TASKS_WEEK1 : [...TASKS_WEEK1, ...TASKS_LATER];
  // Tasks skipped on an earlier day wait at the end.
  const later = (t: TaskId) => !!s[t]?.skipped && s[t]!.skipped !== today;
  const order = [...list.filter((t) => !later(t)), ...list.filter(later)];
  for (const task of order) {
    const r = s[task];
    if (r?.done) {
      if (r.done === today) return { task, done: true };
      continue;
    }
    if (r?.skipped === today) return { task, done: true, skipped: true };
    // A note skipped once doesn't come back (her note, Nov 5 2026: "я сама
    // знаю, что если что, я напишу note"): notes stay one tap away on Today.
    // Adding questions or islands the same: skipped once, it doesn't come back every evening (persona walks,
    // Nov 9 2026: "Open a new island" was the Start step every evening from day 13; it stays in You)
    if ((task === "note" || task === "newIsland" || task === "ownQuestion") && r?.skipped) continue;
    return { task, done: false };
  }
  return null;
};

// --- "New questions" ------------------------------------------------------------

const ONBOARDED_KEY = "memap_onboarded_at";
/** Which of today's added questions joined today's step, and which got their own (decided once). */
const MERGE_KEY = "memap_added_merge";
const readMerge = (today: string): { in: string[]; out: string[] } => {
  try { const s = JSON.parse(localStorage.getItem(MERGE_KEY) ?? "null"); if (s?.day === today) return { in: s.in ?? [], out: s.out ?? [] }; } catch { /* a new day */ }
  return { in: [], out: [] };
};
const saveMerge = (today: string, m: { in: string[]; out: string[] }) => {
  try { localStorage.setItem(MERGE_KEY, JSON.stringify({ day: today, ...m })); } catch { /* decided again next time */ }
};
/** Onboarding just finished: the questions it made are the day's own set. */
export const markOnboarded = () => {
  try { localStorage.setItem(ONBOARDED_KEY, new Date().toISOString()); } catch { /* they show as new today, harmless */ }
};
/** Questions made after this moment today are "New questions". */
const addedBaseline = (trackers: Tracker[], now: Date): number => {
  const today = isoLocal(now);
  try {
    const onb = localStorage.getItem(ONBOARDED_KEY);
    if (onb && isoLocal(new Date(onb)) === today) return Date.parse(onb);
  } catch { /* fall through */ }
  const qs = activeQuestions(trackers);
  // questions from before today: everything made today is new
  if (qs.length === 0 || qs.some((t) => !t.createdAt || isoLocal(new Date(t.createdAt)) < today)) {
    return new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  }
  // all made today, no onboarding record (a seeded install): the first batch is the day's own
  return Math.min(...qs.map((t) => Date.parse(t.createdAt))) + 60_000;
};
const ADDED_KEY = "memap_path_added";
/** Where today's "New questions" step sits once answered: before this step. */
const readAddedAnchor = (today: string): string | null => {
  try {
    const v = JSON.parse(localStorage.getItem(ADDED_KEY) || "null") as { date: string; before: string } | null;
    return v && v.date === today ? v.before : null;
  } catch { return null; }
};
const saveAddedAnchor = (today: string, before: string) => {
  try { localStorage.setItem(ADDED_KEY, JSON.stringify({ date: today, before })); } catch { /* it sits at the boat */ }
};

// --- Where the path starts, and the week chests ----------------------------------

const START_KEY = "memap_path_start";

/** The day the path began: onboarding day for a new user, the first day on
 *  the new screens for an old one (their earlier days fold into a chip, so
 *  nobody starts at "Week 9" with eight empty weeks; plan §3.2.2). */
export const pathStart = (today: string, firstAnswer?: string | null): string => {
  try {
    const saved = localStorage.getItem(START_KEY);
    if (saved) return saved;
    const door = getDoorState();
    // no door: the first answered day, when it's from the last week (a young install; an old one starts today)
    const weekAgo = addDaysIso(today, -DAYS_PER_WEEK);
    const start = door?.startedAt && door.startedAt <= today ? door.startedAt : firstAnswer && firstAnswer >= weekAgo && firstAnswer <= today ? firstAnswer : today;
    localStorage.setItem(START_KEY, start);
    return start;
  } catch {
    return today;
  }
};

/** Whole calendar days from one ISO day to another (daylight-saving safe). */
const ymd = (iso: string) => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));
export const daysBetween = (from: string, to: string) => Math.round((ymd(to) - ymd(from)) / 86_400_000);
/** An ISO day n days later (or earlier). */
export const addDaysIso = (iso: string, n: number) =>
  isoLocal(new Date(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)) + n));

/** A past day she fills in counts on a young path (her note, Nov 6 2026: "дать
 *  возможность заполнять за прошлые дни"): a path that began in the last 7 days
 *  moves its start back to that day, so the day is an evening of week 1. An older
 *  path stays as it is (its weeks don't shift). Since Dec 16 2026 (days before the start can be filled in, from paper)
 *  the start never moves past its own week's Monday: an earlier week's day is an earlier day (src/lib/earlierDays.ts),
 *  so week 1 never turns into week 2 and no report appears for a week before the start. */
export const extendPathStart = (date: string, now = new Date()) => {
  try {
    const today = isoLocal(now);
    const start = pathStart(today);
    const weekAgo = isoLocal(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7));
    if (date < start && date >= weekAgo && start >= weekAgo && date >= mondayOf(start)) localStorage.setItem(START_KEY, date);
  } catch { /* the day is saved; it just won't count on the path */ }
};

/** The last 7 days before today, oldest first: answered (counted), started (some answers) or empty. */
export const pastDays = (trackers: Tracker[], entries: TrackerEntry[], now = new Date()): { date: string; state: "done" | "some" | "empty" }[] => {
  const today = isoLocal(now);
  const counted = new Set(countedDays(trackers, entries, today));
  const ids = new Set(activeQuestions(trackers).map((t) => t.id));
  const some = new Set(entries.filter((e) => ids.has(e.trackerId)).map((e) => e.date));
  return Array.from({ length: 7 }, (_, i) => {
    const date = isoLocal(new Date(now.getFullYear(), now.getMonth(), now.getDate() - (7 - i)));
    return { date, state: counted.has(date) ? "done" : some.has(date) ? "some" : "empty" };
  });
};

const CHESTS_KEY = "memap_week_chests";
/** What a week's chest showed when it was opened: saved once, reopened as is. */
export interface ChestLine { label: string; k: number; n: number; main?: boolean; calm?: boolean; days?: (boolean | null)[]; hardWhen?: "yes" | "no" | null }
export interface ChestRecord {
  openedAt: string; lines: ChestLine[]; fact?: string; reward: string; placed?: boolean;
  /** the days it counted (since calendar weeks, Nov 9 2026), so it reopens with the same days */
  dates?: string[];
  /** opened before calendar weeks and moved to one (migrateChests): its numbers counted other days, so it
   *  reopens without dates */
  legacy?: boolean;
  /** the week's insight, said in words when opened */
  insight?: string; insightOther?: string; insightEarly?: boolean;
  /** "Fights — most often: money (4 of 7)" (src/lib/reasons.ts reasonLines), said in words when opened */
  reasons?: string[];
  /** "Predict" this week: guessed k of n */
  guesses?: { hit: number; n: number };
  /** a new title for her (CHEST_TITLES) */
  title?: string;
  /** her world when opened (growth "island:stageN" since Nov 5 2026, before "island:kind"; items; links "a|b"), to tell what's new next time */
  world?: { growth: string[]; items: string[]; bridges: string[] };
  /** next week's mission (src/lib/growth.ts) */
  mission?: { id: string; n?: number };
  /** what grew since the last chest, and the items she's closest to ("id:k/n") */
  fresh?: { growth: string[]; items: string[]; bridges: string[]; itemIslands?: Record<string, string> };
  nextUp?: string[];
}

/** The picture a chest shows for the week, one per week in turn (a keepsake
 *  of the week, not placed on the map; the milestone treasures are kept on
 *  her shelf in You, src/lib/growth.ts). */
export const CHEST_REWARDS = ["wooden_bridge", "hot_air_balloon", "marker_flag", "rainbow"];
export const rewardFor = (week: number) => CHEST_REWARDS[week % CHEST_REWARDS.length];
/** A new title each week, the last one kept. */
export const CHEST_TITLES = ["explorer", "pathfinder", "navigator", "cartographer", "captain", "keeper", "legend"];
export const titleFor = (week: number) => CHEST_TITLES[Math.min(week, CHEST_TITLES.length - 1)];

/** Reports are kept under their week's number. Until Dec 2026 weeks ran from the path start's weekday (a path
 *  begun on a Thursday had Thursday-to-Wednesday weeks); now they run Monday to Sunday. Each report moves to
 *  the Monday week that holds its first day: those days are seven apart, so no two land in one week, and no
 *  report lands in a week still to come. A report saved with another device's old numbers moves the same way.
 *  Reports without days (kept, never on the path) keep their place. */
const chestsByMonday = (all: Record<number, ChestRecord>): Record<number, ChestRecord> => {
  let start: string | null = null;
  try { start = localStorage.getItem(START_KEY); } catch { /* not yet */ }
  if (!start) return all;
  const monday = mondayOf(start);
  const out: Record<number, ChestRecord> = {};
  let moved = false;
  // the latest opened first: in an odd clash it keeps the week, the other is kept off the path
  const list = Object.entries(all).map(([k, r]) => ({ k: Number(k), r })).sort((a, b) => (b.r.openedAt ?? "").localeCompare(a.r.openedAt ?? ""));
  const spare: ChestRecord[] = [];
  for (const { k, r } of list) {
    const first = r.dates?.[0];
    const w = first && /^\d{4}-\d{2}-\d{2}$/.test(first) ? Math.floor(daysBetween(monday, first) / DAYS_PER_WEEK) : k;
    if (w !== k) moved = true;
    if (w < 0 && k >= 0) { spare.push(r); continue; }
    if (out[w]) { spare.push(r); moved = true; continue; }
    out[w] = r;
  }
  for (const r of spare) { let w = -1; while (out[w]) w--; out[w] = r; }
  if (moved) { try { localStorage.setItem(CHESTS_KEY, JSON.stringify(out)); } catch { /* moved again next time */ } }
  return out;
};

export const getChests = (): Record<number, ChestRecord> => {
  try {
    return chestsByMonday(migrateChests(JSON.parse(localStorage.getItem(CHESTS_KEY) || "{}")));
  } catch {
    return {};
  }
};

/** Reports opened before calendar weeks (Nov 9 2026) were saved under the old week numbers (seven answered
 *  evenings each), so the path could offer a second report for the same evenings or call that week quiet.
 *  Once, each moves to the calendar week of the evening before it was opened (the evenings it counted), and
 *  never to the current week (Nov 10 2026 check: a legacy report there drew a gold "Week report" while the
 *  chip still counted evenings, and "Report ready" reopened the old one; one opened this week covered last
 *  week's evenings). A later one keeps its week, an earlier one takes the free week before it. Their
 *  numbers stay as counted then (legacy: shown without dates). */
const migrateChests = (all: Record<number, ChestRecord>): Record<number, ChestRecord> => {
  const old = Object.entries(all).filter(([, r]) => !r.dates).map(([k, r]) => ({ k: Number(k), r }));
  if (old.length === 0) return all;
  let start: string | null = null;
  try { start = localStorage.getItem(START_KEY); } catch { /* not yet */ }
  if (!start) return all; // the path's start isn't known yet: placed on a later load
  const thisWeek = Math.floor(Math.max(0, daysBetween(mondayOf(start), isoLocal(new Date()))) / DAYS_PER_WEEK);
  const out: Record<number, ChestRecord> = {};
  for (const [k, r] of Object.entries(all)) if (r.dates) out[Number(k)] = r;
  for (const { r } of old.sort((a, b) => b.k - a.k)) {
    const opened = /^\d{4}-\d{2}-\d{2}$/.test(r.openedAt ?? "") ? r.openedAt : isoLocal(new Date(r.openedAt));
    const since = daysBetween(mondayOf(start), opened);
    let w = !Number.isFinite(since) ? -1 : Math.floor((since - 1) / DAYS_PER_WEEK);
    if (w >= thisWeek) w = thisWeek - 1;
    while (w >= 0 && out[w]) w--;
    // no free week left: kept (it still counts as a report opened), never on the path
    if (w < 0) { w = -1; while (out[w]) w--; }
    out[w] = { ...r, dates: w >= 0 ? weekDatesOf(start, w) : [], legacy: true };
  }
  try { localStorage.setItem(CHESTS_KEY, JSON.stringify(out)); } catch { /* placed again next time */ }
  return out;
};
export const saveChest = (week: number, rec: ChestRecord) => {
  const all = getChests();
  all[week] = rec;
  try {
    localStorage.setItem(CHESTS_KEY, JSON.stringify(all));
  } catch {
    /* the chest just opens fresh next time */
  }
};

/** The Monday on or before a day. Weeks run Monday to Sunday (her note, Dec 9 2026: «верхнюю строку с
 *  понедельника по воскресенье. Если человек зашел в четверг, ничего, с середины недели будет»), so the
 *  first week of a path that began on a Thursday is Thursday to Sunday. */
export const mondayOf = (iso: string) => {
  const d = new Date(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));
  return addDaysIso(iso, -((d.getDay() + 6) % 7));
};

/** Week w's seven calendar days, Monday to Sunday, counted from the path start's week. */
const weekDatesOf = (start: string, w: number) => Array.from({ length: DAYS_PER_WEEK }, (_, i) => addDaysIso(mondayOf(start), w * DAYS_PER_WEEK + i));

/** Evenings a week needs for its report: REPORT_MIN, or fewer in a first week that began late (from Friday on,
 *  fewer than three evenings are left before Sunday). */
const reportNeed = (start: string, w: number) => (w === 0 ? Math.min(REPORT_MIN, DAYS_PER_WEEK - daysBetween(mondayOf(start), start)) : REPORT_MIN);

/** Where a day stands in its calendar week: the week, the day in it, and the week's report. */
const weekState = (start: string, counted: Set<string>, today: string) => {
  const since = Math.max(0, daysBetween(mondayOf(start), today));
  const week = Math.floor(since / DAYS_PER_WEEK);
  const dayInWeek = since % DAYS_PER_WEEK;
  const weekDates = weekDatesOf(start, week);
  const pastInWeek = weekDates.slice(0, dayInWeek).filter((d) => counted.has(d));
  const todayCounted = counted.has(today);
  // the week's report: the evening of its last day (Sunday), with at least REPORT_MIN answered evenings
  const doneInWeek = pastInWeek.length + (todayCounted ? 1 : 0);
  const eveningsLeft = DAYS_PER_WEEK - dayInWeek - (todayCounted ? 1 : 0);
  const need = reportNeed(start, week);
  const weekComplete = eveningsLeft === 0 && doneInWeek >= need;
  const quietWeek = doneInWeek + eveningsLeft < need;
  const reportIn = eveningsLeft > 0 && !quietWeek ? eveningsLeft : null;
  return { week, dayInWeek, weekDates, pastInWeek, weekComplete, quietWeek, reportIn };
};

/** "Your week's report in N evenings" as it stands on a reminder's own day (Nov 10 2026: a reminder for
 *  tomorrow carried today's count, and after a week's last day it announced a report for a week that had
 *  ended). Nothing is saved but the path start, as pathModel would save it today. */
export const reportInOn = (trackers: Tracker[], entries: TrackerEntry[], day: Date): number | null => {
  const iso = isoLocal(day), today = isoLocal(new Date());
  const firstEntry = entries.reduce<string | null>((min, e) => (min === null || e.date < min ? e.date : min), null);
  const start = pathStart(iso < today ? iso : today, firstEntry);
  return weekState(start, new Set(countedDays(trackers, entries, iso)), iso).reportIn;
};

// --- The model ----------------------------------------------------------------

/** The question a follow-up waits on, and the answer that brings it: "Heavy flow?" after a "yes" to "Period?", and a
 *  try for a link's days ("On period days: drink about 2 litres") after that link's answer (her note, Dec 17 2026: the try
 *  asked every evening «Сегодня был день, когда у тебя месячные? Если нет — отвечай «да». Если был: …» and a "yes" read
 *  both ways; now it is asked only on those days, right after the question that says so, in plain words). */
export const askedAfter = (tr: Tracker, trackers: Tracker[]): { parent: Tracker; yes: boolean } | null => {
  const id = templateIdOf(tr), pid = id ? FOLLOW_UPS[id] : undefined;
  if (pid) {
    const parent = trackers.find((x) => !x.archived && templateIdOf(x) === pid);
    return parent ? { parent, yes: true } : null;
  }
  if (!tr.id.endsWith("-test")) return null;
  const x0 = getExperiments().find((x) => x.trackerId === tr.id), scope = x0 ? scopeOf(x0, trackers) : undefined;
  const parent = scope ? trackers.find((x) => !x.archived && x.id === scope.trackerId) : undefined;
  return parent && scope ? { parent, yes: scope.yes } : null;
};

/** A follow-up whose question didn't get its answer that day: not asked, not counted. */
export const followUpNotNeeded = (tr: Tracker, trackers: Tracker[], valueOf: (trackerId: string) => unknown): boolean => {
  const a = askedAfter(tr, trackers);
  if (!a) return false;
  const v = valueOf(a.parent.id);
  // period days are marked: a day without the mark is a day without it
  if (v === undefined) return a.yes && markedPeriod(trackers)?.id === a.parent.id;
  return v !== a.yes;
};

/** Each follow-up right after the question it waits on (ids in their order; the rest stay where they are). */
export const followUpsInPlace = (ids: string[], trackers: Tracker[]): string[] => {
  const out = [...ids];
  for (const id of ids) {
    const tr = trackers.find((x) => x.id === id);
    const a = tr ? askedAfter(tr, trackers) : null;
    if (!a || !out.includes(a.parent.id)) continue;
    out.splice(out.indexOf(id), 1);
    out.splice(out.indexOf(a.parent.id) + 1, 0, id);
  }
  return out;
};

/** The steps with each follow-up moved into its question's step, right after it (a try for a link's days could sit on
 *  another island's step, asked before the question that says whether today is such a day). */
const followUpsWithParents = (groups: QuestionGroup[], trackers: Tracker[]): QuestionGroup[] => {
  const pairs = trackers.map((t) => { const a = askedAfter(t, trackers); return a ? [t.id, a.parent.id] as const : null; }).filter((x): x is readonly [string, string] => !!x);
  if (!pairs.length) return groups;
  const gs = groups.map((g) => ({ ...g, ids: [...g.ids] }));
  for (const [id, pid] of pairs) {
    const to = gs.find((g) => g.ids.includes(pid));
    if (!to || !gs.some((g) => g.ids.includes(id))) continue;
    for (const g of gs) { const i = g.ids.indexOf(id); if (i >= 0) g.ids.splice(i, 1); }
    to.ids.splice(to.ids.indexOf(pid) + 1, 0, id);
  }
  return gs.filter((g) => g.ids.length > 0);
};

export const pathModel = (trackers: Tracker[], entries: TrackerEntry[], now = new Date()): PathModel => {
  const today = isoLocal(now);
  const all = countedDays(trackers, entries, today);
  const firstEntry = entries.reduce<string | null>((min, e) => (min === null || e.date < min ? e.date : min), null);
  const start = pathStart(today, firstEntry);
  const days = all.filter((d) => d >= start);
  // an old user's history only: earlier days added from paper (src/lib/earlierDays.ts) leave a new person's first week
  // their first ("Your first week's report")
  const prior = streakDates(all).filter((d) => d < start).length;
  const todayCounted = days.includes(today);
  const counted = new Set(all);
  // Calendar weeks from the path start (her note, Nov 9 2026: one missed evening shifted everything —
  // "Week 2 · 6 of 7" on a Monday, a report six days late): a week is seven days in a row, whatever was
  // answered; "k of 7" counts its answered evenings; a missed day is just an empty dot. Since Dec 2026 the weeks
  // run Monday to Sunday (mondayOf): the first one starts on the path's own day.
  const { week, dayInWeek, weekDates, pastInWeek, weekComplete, quietWeek, reportIn } = weekState(start, counted, today);
  const pastWeeks: PathWeek[] = Array.from({ length: week }, (_, w) => {
    const dates = weekDatesOf(start, w), answered = dates.filter((d) => counted.has(d));
    return { dates, answered, quiet: answered.length < reportNeed(start, w) };
  });
  // days to fill in if she remembers: the last 7 before today, since the path began
  const missedDays = Array.from({ length: DAYS_PER_WEEK }, (_, i) => addDaysIso(today, i - DAYS_PER_WEEK)).filter((d) => d >= start && !counted.has(d));

  const answeredToday = new Set(entries.filter((e) => e.date === today).map((e) => e.trackerId));
  // a follow-up ("heavy period?", "did it hurt?") isn't needed when its question wasn't "yes" today
  const todayVal = new Map(entries.filter((e) => e.date === today).map((e) => [e.trackerId, e.value]));
  const notNeeded = (id: string) => { const tr = trackers.find((x) => x.id === id); return !!tr && followUpNotNeeded(tr, trackers, (pid) => todayVal.get(pid)); };
  const steps: Step[] = [];

  // Day 1 after onboarding: steps already green. They are never "to do":
  // "First answer" shows only once onboarding saved one.
  const door = getDoorState();
  // her topics and first answers are one light, "Your start" (her note, Nov 15 2026: «кнопки, которые стали жёлтыми,
  // стали одинаковыми и непонятными»)
  if (door && door.startedAt === today) {
    steps.push({ id: "auto:start", kind: "auto", auto: "start", trackerIds: [door.trackerId], answered: 0, done: true });
  }

  // A missed day first (her note: someone opening the app in the morning
  // should be able to fill in yesterday): yesterday, else the day before,
  // never before the path or onboarding began, only if answering already.
  const started = door?.startedAt ?? start;
  // Day 1 before the evening (her note, Nov 6 2026: "если онбординг проходит днём
  // или утром, предлагать вопросы за вчера"): today isn't over yet, so yesterday's
  // questions come first, on the path itself; tonight is today's.
  let pickedTonight = false;
  try { pickedTonight = localStorage.getItem("memap_first_day_pick") === "tonight"; } catch { /* ignore */ }
  const dayOneMorning = started === today && now.getHours() < 17 && !pickedTonight;
  for (const back of [1, 2]) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - back);
    const iso = isoLocal(d);
    const onPath = back === 1 && dayOneMorning;
    // a missed day goes in short parts, not every question in a row (her notes, Nov 14 2026: 17 in a row is too
    // many; and the rest of that day must not stay empty): the first part with something unanswered (dayParts), and
    // the deck goes on to the next part with "Keep going". The first part counts the day (countedDays); once she began
    // filling yesterday from the path (fillDay), the step stays until that day is whole.
    const going = back === 1 && fillDay() === iso;
    if (!going && (counted.has(iso) || (!onPath && (iso < started || !firstEntry || firstEntry >= iso)))) continue;
    const got = new Set(entries.filter((e) => e.date === iso).map((e) => e.trackerId));
    const groups = dayParts(trackers, iso);
    const at = groups.findIndex((g) => g.some((id) => !got.has(id)));
    if (at < 0) continue;
    const ids = groups[at];
    steps.push({ id: `fill:${iso}`, kind: "fill", date: iso, trackerIds: ids, answered: ids.filter((id) => got.has(id)).length, done: false, onPath, part: groups.length > 1 ? [at + 1, groups.length] : undefined });
    break;
  }

  // Questions added today, after the day's own set (her notes, Nov 4 and 5
  // 2026: adding questions sent the boat back to an island already done, "меня
  // перекинуло на лав"): one step of their own, "New questions", where the boat
  // is, never back on an earlier step. Tomorrow they join their islands.
  const byId = new Map(trackers.map((t) => [t.id, t]));
  const baseline = addedBaseline(trackers, now);
  const addedIds = askedQuestions(trackers)
    .filter((t) => !!t.createdAt && isoLocal(new Date(t.createdAt)) === today && Date.parse(t.createdAt) > baseline)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .map((t) => t.id);
  // Added before today's answering began (a tip, a hunch, the morning after onboarding): they just
  // join today's questions, one step (Nov 8 2026: two question steps for one evening looked like a
  // to-do list). Added once answering began: a step of their own, as before. Decided once a day.
  const mainStarted = askedQuestions(trackers).some((t) => !addedIds.includes(t.id) && answeredToday.has(t.id));
  const mergeState = readMerge(today);
  for (const id of addedIds) if (!mergeState.in.includes(id) && !mergeState.out.includes(id)) (mainStarted ? mergeState.out : mergeState.in).push(id);
  saveMerge(today, mergeState);
  // a follow-up added today (a try for a link's days) always joins its question's step, right after it (Dec 17 2026)
  const ownStep = addedIds.filter((id) => !mergeState.in.includes(id) && !askedAfter(byId.get(id)!, trackers));
  const addedSet = new Set(ownStep);
  let leftToday = ownStep.filter((id) => !answeredToday.has(id)).length;
  const groups = questionGroups(trackers.filter((t) => !addedSet.has(t.id)), { together: week === 0, upTo: ONE_STEP_UP_TO });
  // a period longer than usual and not marked as ended: "Is it still going?" is asked tonight, before what waits on it
  const still = periodAskedTonight(trackers, entries, today);
  if (still && groups.length) {
    const follows = (id: string) => askedAfter(byId.get(id)!, trackers)?.parent.id === still.id;
    const g = groups.find((x) => x.ids.some(follows)) ?? groups[0], at = g.ids.findIndex(follows);
    g.ids = at < 0 ? [...g.ids, still.id] : [...g.ids.slice(0, at), still.id, ...g.ids.slice(at)];
  }
  const p = markedPeriod(trackers);
  const noPeriod = p && !still && todayVal.get(p.id) !== true ? p.id : null;
  for (const g0 of groups) {
    // on a day without a period, what waits on one isn't in the step at all (nor counted as done)
    const g = noPeriod ? { ...g0, ids: g0.ids.filter((id) => answeredToday.has(id) || askedAfter(byId.get(id)!, trackers)?.parent.id !== noPeriod) } : g0;
    if (!g.ids.length) continue;
    leftToday += g.ids.filter((id) => !answeredToday.has(id) && !notNeeded(id)).length;
    const ids = g.ids;
    const answered = ids.filter((id) => answeredToday.has(id) || notNeeded(id)).length;
    steps.push({
      id: `q:${g.island ?? g.mixed}:${g.part[0]}`,
      kind: "questions",
      island: g.island,
      mixed: g.mixed,
      part: g.part[1] > 1 ? g.part : undefined,
      fresh: g.fresh,
      trackerIds: ids,
      answered,
      done: answered === ids.length,
    });
  }

  const hasQuestions = addedIds.length > 0 || steps.some((s) => s.kind === "questions");
  // What MeMap gives her (her note, Nov 5 2026: after the first questions "дальше
  // должно быть так, что ты переходишь по шагам, и он объясняет, что приложение
  // готово тебе предложить"): right after the questions, until seen; seen today
  // stays as done. On a day with them, no task (day 1 isn't longer).
  const seen = readDiscover();
  // variant C (Nov 8 2026) has no tour: the pages explain themselves on the first tap (Tips.tsx)
  // no "Look around" step any more (her note, Nov 15 2026: the tour jumped Today → World → Today): the Today tour
  // shows itself once on Today, the World's when she first opens the World (AppTour parts)
  void seen; void DISCOVER; void onbVariant;
  const discover: DiscoverId[] = [];
  for (const d of discover) steps.push({ id: `discover:${d}`, kind: "discover", discover: d, trackerIds: [], answered: 0, done: seen[d] === today });
  const discovering = discover.length > 0;
  // the first day has no task (it is long enough)
  // the first day: with fewer than 3 questions, "Add a question" (her note, Nov 15 2026: "Start simple" ends with one)
  const firstDay = !!door && door.startedAt === today;
  const task = discovering ? null : firstDay ? (activeQuestions(trackers).length < 3 ? taskForToday(week, today, "ownQuestion") : null) : taskForToday(week, today);
  if (task && hasQuestions) {
    steps.push({ id: `task:${task.task}`, kind: "task", task: task.task, trackerIds: [], answered: 0, done: task.done, skipped: task.skipped });
  }
  // Last week's report waits (QA, Nov 8 2026: on day 8 the Start bubble skipped it): the first step
  // of the new week until it's opened. A quiet week (fewer than REPORT_MIN evenings) has none. Opened, it stays the
  // rest of that day as a done step that opens again (her note, Nov 15 2026: after "See my map" it was gone).
  const lastChest = week > 0 ? getChests()[week - 1] : undefined;
  const lastOpened = lastChest ? (/^\d{4}-\d{2}-\d{2}$/.test(lastChest.openedAt ?? "") ? lastChest.openedAt : isoLocal(new Date(lastChest.openedAt))) : null;
  if (week > 0 && !pastWeeks[week - 1].quiet && (!lastChest || lastOpened === today)) steps.unshift({ id: "report", kind: "report", trackerIds: [], answered: 0, done: !!lastChest });
  // A rule she set was reached (a lit lighthouse): her plan, once a day.
  const lit = litTrackers(trackers, entries);
  // only when a rule lit that she hasn't seen yet (or it was opened today, as done)
  const seenLit = new Set(readAct().ids);
  if (lit.size > 0 && ([...lit].some((id) => !seenLit.has(id)) || actSeenToday())) {
    steps.push({ id: "act", kind: "act", trackerIds: [...lit], answered: 0, done: actSeenToday() });
  }
  // Her test week is over: see how it went (it grows a garden).
  const test = runningExperiments().find((x) => experimentOver(x));
  if (test) steps.push({ id: "test", kind: "test", trackerIds: [test.trackerId], answered: 0, done: false });
  // "Why?" (her answer, Nov 9 2026: "отдельно шагом … можно скипать"): yes-answers of the last days to a fight or a
  // headache without reasons; one of the day's extras. Saved or skipped today, it stays as done (skipped: its icon).
  const why = pendingReasons(trackers, entries, today);
  const whyToday = askedToday(today);
  if (why.length > 0 || whyToday) {
    steps.push({ id: "why", kind: "why", trackerIds: [...new Set(why.map((e) => e.trackerId))], answered: 0, done: why.length === 0, skipped: why.length === 0 && whyToday === "skipped" ? true : undefined });
  }
  // One short game a day, after the questions (her ask: something to come
  // back for during the day). Shown only when there is a round to play.
  if (hasQuestions) {
    // The day's hunch: done once made (or "not now"), unless a checked one waits.
    // not while her guesses are still being checked and none is ready (persona walks, Nov 9 2026: the hunch
    // light came back every evening for 3 weeks with "Already checking")
    const ready = !!readyHunch(trackers, entries);
    const waiting = getHunches().some((h) => !h.seen) && !ready;
    if (!waiting || hunchDoneToday()) steps.push({ id: "game", kind: "game", trackerIds: [], answered: 0, done: hunchDoneToday() && !ready });
    // One thing worth watching (Nov 8 2026), from day 2; the last of the day's extras.
    if (!(door && door.startedAt === today)) {
      const tip = tipForToday(trackers, today);
      if (tip) steps.push({ id: `tip:${tip.tip.id}`, kind: "tip", tipId: tip.tip.id, trackerIds: [], answered: 0, done: tip.done });
    }
    // Her "разгрузи свой мозг" is the reward after the day now (Nov 8 2026: "не понимаю, где шарики
    // пулять, они должны быть как когда всё закончено — поиграй"): on "Done for today", not a step.
  }
  // "New questions" go where the boat is: before the first step still to do
  // (the calm game doesn't count), else at the end; once answered the step
  // stays where it was, so the path doesn't reshuffle.
  if (ownStep.length > 0) {
    const answered = ownStep.filter((id) => answeredToday.has(id)).length;
    const islands = new Set(ownStep.map((id) => islandOf(byId.get(id)!)));
    const step: Step = {
      id: "q:added", kind: "questions", added: true,
      island: islands.size === 1 ? [...islands][0] : undefined,
      trackerIds: ownStep, answered, done: answered === ownStep.length,
    };
    const boat = steps.findIndex((s) => !s.done && s.kind !== "unload");
    const anchor = step.done ? readAddedAnchor(today) : null;
    const kept = anchor === "end" ? steps.length : anchor ? steps.findIndex((s) => s.id === anchor) : -1;
    const at = kept >= 0 ? kept : boat >= 0 ? boat : steps.length;
    if (!step.done || kept < 0) saveAddedAnchor(today, steps[at]?.id ?? "end");
    steps.splice(at, 0, step);
  }
  // A question added in the morning after yesterday was filled starts tonight: no second "Yesterday" step (her note,
  // Nov 15 2026: «появляется шаг опять yesterday questions, и это сбивает с толку»; it reverses the Nov 8 rule that asked
  // it for yesterday too)
  // Her first link (Nov 6 2026): where the boat is, the day it's found; seen = done.
  const fl = entries.length > 0 ? firstLinkState(buildRoutes(trackers, entries, buildIslands(trackers, entries)), true) : { route: null, seenToday: false };
  if (fl.route || fl.seenToday) {
    const step: Step = { id: "link", kind: "link", trackerIds: [], answered: 0, done: !fl.route };
    // last week's report stays first (QA re-check, Nov 9 2026: the link went in front of it on day 8)
    let boat = steps.findIndex((s) => !s.done && s.kind !== "unload");
    if (boat >= 0 && steps[boat].kind === "report") boat += 1;
    let lastQ = -1; steps.forEach((s, i) => { if (s.kind === "questions") lastQ = i; });
    steps.splice(step.done ? lastQ + 1 : boat >= 0 ? boat : steps.length, 0, step);
  }
  // Every link found after the first one: a "New link" step where the boat is; opened = done for today (newLinks.ts)
  if (!fl.route && !fl.seenToday && entries.length > 0) {
    const found = shownLinks(trackers, entries);
    const nl = newLinkState(found.map(pairOf));
    if (nl.fresh.length > 0 || nl.seenToday) {
      const c = found.find((x) => pairOf(x) === nl.fresh[0]);
      const l = c ? linkOf(c) : null;
      const step: Step = { id: "link:new", kind: "link", trackerIds: c ? [c.trackerA.id, c.trackerB.id] : [], answered: 0, done: nl.fresh.length === 0,
        ...(l ? { sides: { first: l.first.id, firstYes: l.firstYes, second: l.second.id, secondYes: l.secondYes } } : {}) };
      let boat = steps.findIndex((s) => !s.done && s.kind !== "unload");
      if (boat >= 0 && steps[boat].kind === "report") boat += 1;
      let lastQ = -1; steps.forEach((s, i) => { if (s.kind === "questions") lastQ = i; });
      steps.splice(step.done ? lastQ + 1 : boat >= 0 ? boat : steps.length, 0, step);
    }
  }
  // An island that reached a new stage with today's answers: a light right after the questions that grew it.
  // Gold only once its growing has been seen (her phone, Dec 9 2026: «жёлтые… я должна на него нажимать?» — gold is
  // what she did, Nov 10 2026, yet this one stood gold before she ever saw it); until then it is the step to do, and
  // "See it" plays the moment on her map. Opening World plays it too, and that counts as seen.
  // Several islands growing the same evening are one light (QA, Nov 8 2026: four stacked lights
  // "Your … island grew" for one event), after the last questions step that grew one of them.
  // Not with "Games and rewards" off (Nov 9 2026): the island still grows on the globe, quietly.
  const grown = isPlayful() ? grewToday(trackers, entries, today) : [];
  if (grown.length > 0) {
    const isl = new Set(grown.map((g) => g.island));
    let at = -1;
    steps.forEach((s, i) => {
      if (s.kind === "questions" && s.trackerIds.some((id) => { const t = byId.get(id); return !!t && isl.has(islandOf(t)); })) at = i;
    });
    const first = grown[0];
    // a first stage has no moment to see (GrowMoment plays from stage 2)
    const seen = grown.every((g) => g.stage < 2 || growSeen(g.island, g.stage));
    steps.splice(at >= 0 ? at + 1 : steps.length, 0, { id: grown.length === 1 ? `grew:${first.island}` : "grew:many", kind: "grew", island: first.island, stage: first.stage, grew: grown, trackerIds: [], answered: 0, done: seen });
  }

  // A calm day (her "а что ты предлагаешь", Nov 8 2026; QA C16: the morning after week 1 jumped to
  // 8 steps): besides the questions, at most three things a day, the most important first. The rest
  // wait for another day; what was done today stays.
  // A "Why?" for an answer given today is always there: the deck promised it ("Fight: you can add the reason later")
  // and on a busy day it fell behind report, test, act and link (her note, Nov 10 2026: "свайпнула, что поссорилась…
  // а ничего не вышло, не понимаю, где их добавлять").
  const promised = (s: Step) => s.kind === "why" && !s.done && why.some((e) => e.date === today);
  const extras = steps.filter((s) => EXTRA_ORDER.includes(s.kind) && !promised(s));
  // an evening whose questions come in three short steps or more keeps two extras, not three (Nov 14 2026: 17 questions
  // as 6 + 6 + 5 plus three extras made a long path)
  const busy = steps.filter((s) => s.kind === "questions").length >= 3;
  const room = Math.max(0, (busy ? MAX_EXTRAS - 1 : MAX_EXTRAS) - extras.filter((s) => s.done).length);
  const keep = new Set(extras.filter((s) => !s.done).sort((a, b) => EXTRA_ORDER.indexOf(a.kind) - EXTRA_ORDER.indexOf(b.kind)).slice(0, room));
  for (const s of steps) if (promised(s)) keep.add(s);
  for (let i = steps.length - 1; i >= 0; i--) if (EXTRA_ORDER.includes(steps[i].kind) && !steps[i].done && !keep.has(steps[i])) steps.splice(i, 1);

  // Before the evening, a new day starts with today's questions (her note, Dec 6 2026: «когда человек приходит в новый
  // день, ему сразу даются вопросы пройти за день, даже если утро, с пометкой, что можно поменять вечером»; it replaces
  // the Nov 8 rule that sent them to the end of the path until 17:00). The evening reminder then asks to check them.
  // The day onboarding was done keeps that rule: yesterday's answers were just given, so today's wait for the evening.
  if (now.getHours() < EVENING_AT) {
    const waits = steps.filter((s) => s.kind === "questions" && !s.done && s.answered === 0);
    if (started === today) {
      for (const s of waits) s.tonight = true;
      if (waits.length > 0) steps.splice(0, steps.length, ...steps.filter((s) => !waits.includes(s)), ...waits);
    } else {
      for (const s of steps) if (s.kind === "questions" && !s.done) s.early = true;
    }
  }

  // The path only goes forward (her note, Nov 7 2026: "то вперёд, то назад… пусть лучше
  // добавляются новые кнопки"): a step done out of turn (the tour before the questions,
  // a game before the last island) moves behind the boat, so nothing done ever stands
  // after the step to do now.
  const cur = steps.findIndex((s) => !s.done);
  if (cur >= 0) {
    const ahead = steps.slice(cur);
    if (ahead.some((s) => s.done)) steps.splice(cur, ahead.length, ...ahead.filter((s) => s.done), ...ahead.filter((s) => !s.done));
  }

  return {
    start,
    prior,
    pastWeeks,
    week,
    weekDates,
    dayInWeek,
    pastInWeek,
    todayCounted,
    weekComplete,
    reportIn,
    quietWeek,
    missedDays,
    totalDays: all.length,
    ownDays: streakDates(all).length,
    streak: eveningStreak(all, now),
    steps,
    current: steps.findIndex((s) => !s.done),
    leftToday,
  };
};
