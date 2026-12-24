// The early finding (Dec 24 2026, her plan: people saw their first link on day 9-10, and most were gone by then).
// A link has to be proved (linkProof.ts), and that takes weeks; three or four days can't prove one. So before the first link MeMap says only what is plainly true about these days, and says it is early:
// - "count", from the 3rd answered day, one question is enough: "You felt drained after work on 2 of 3 days."
// - "guess", from the 4th: two answers that fell on the same days every time, marked as possible chance: "Both days you
//   had a headache, you slept under 7 hours." Only pairs from the app's own list of what may lead to what
//   (relatedQuestions.ts), only with one of the person's own topics in them, and only while it held every time: with six
//   questions a perfect match over four days comes up by chance in more than half of all cases (simulated Dec 24 2026).
//   From ten days on it no longer has to hold every time, only clearly more often than on the other days, and those are
//   counted beside it ("On other days: 2 of 9"): a real link has misses too, and proving it takes weeks (linkProof.ts).
// Never a cause, never a medical conclusion, and never about a partner shouting or saying hurtful things.
import type { TFunction } from "i18next";
import type { Tracker, TrackerEntry } from "@/types/tracker";
import { answerPast, cap } from "@/lib/answerPhrases";
import { track } from "@/lib/analytics";
import { CYCLE } from "@/lib/findingForms";
import { computeCorrelations, isSensitiveTrackerTitle } from "@/lib/correlations";
import { getDoor, getDoorState, isoLocal } from "@/lib/doors";
import { isHardAnswer, isNeutralQuestion, isTestQuestion, linkWorthShowing } from "@/lib/islands";
import { LINKS_AT, addDaysIso, countedDays } from "@/lib/pathSteps";
import { getSuspectTemplateIds, matchTemplateIdByTitle } from "@/lib/relatedQuestions";
import { isNaturalPair } from "@/lib/bodyTemplates";
import { HOME_HARM_IDS, MOOD_SUPPORT_IDS } from "@/lib/supportLines";

/** Answered days before the first finding, and before the first guess. */
export const FINDING_AT = 3;
export const GUESS_AT = 4;
/** Past this many answered days the Done card has nothing early to say (and the links aren't worked out again there). */
const EARLY_UNTIL = 28;
/** The days a count looks at, newest first. */
const COUNT_DAYS = 10;
/** The days a guess counts, the latest ones: as many as its dots show. */
const GUESS_DAYS = 14;
/** From this many days a guess may have misses: at least `side` days with the thing and without, on two of three of them
 *  what comes with it, and on no more than one of three others. */
const LEANS = { from: 10, side: 4, with: 2 / 3, other: 1 / 3 };
/** Guesses shown before the first link: more would be a new coincidence every evening. */
const MAX_GUESSES = 3;

export interface CountFinding { kind: "count"; id: string; yes: boolean; k: number; n: number; days: { date: string; on: boolean }[] }
export interface GuessFinding {
  kind: "guess";
  /** the thing itself, and what fell on the same days (the answers that count) */
  target: string; targetYes: boolean; suspect: string; suspectYes: boolean;
  /** the suspect was there the day before (a night's question and the day that led to it) */
  dayBefore: boolean;
  /** on k of the n days with the thing */
  k: number; n: number;
  /** and on the days without it */
  other: { k: number; n: number };
  /** still every time, and never on the other days; with ten days and more, clearly more often than on the others */
  holds: boolean;
  days: { date: string; target: boolean; suspect: boolean }[];
}
export type EarlyFinding = CountFinding | GuessFinding;

const live = (trackers: Tracker[]) => trackers.filter((x) => !x.archived && x.source !== "play" && !isTestQuestion(x));
const idOf = (x: Tracker) => matchTemplateIdByTitle(x.title) ?? "";
const answersOf = (id: string, entries: TrackerEntry[]) => {
  const m = new Map<string, boolean>();
  for (const e of entries) if (e.trackerId === id && typeof e.value === "boolean") m.set(e.date, e.value);
  return m;
};
/** The person's topics, the main one first. */
const topicIds = (): string[] => {
  const door = getDoorState();
  return door ? [door.trackerId, ...(door.extra ?? []).map((x) => x.trackerId)] : [];
};

// --- What keeps coming back ---------------------------------------------------------------------------------------
export const countFinding = (trackers: Tracker[], entries: TrackerEntry[]): CountFinding | null => {
  const topics = topicIds(), door = getDoorState();
  const wantsGood = !!door && getDoor(door.id)?.branch === "good";
  const found: { f: CountFinding; rank: number }[] = [];
  live(trackers).forEach((x, order) => {
    const id = idOf(x);
    if (HOME_HARM_IDS.has(id) || isSensitiveTrackerTitle(x.title)) return;
    const topic = topics.indexOf(x.id), neutral = isNeutralQuestion(x);
    // a period comes back by itself: told only when it is the topic
    if (topic < 0 && CYCLE.has(id)) return;
    // a wish has no hard or good answer: it is told only when it is the topic itself ("You wanted to quit your job…")
    if (neutral && topic < 0) return;
    const got = [...answersOf(x.id, entries)].sort(([a], [b]) => (a < b ? -1 : 1)).slice(-COUNT_DAYS);
    if (got.length < FINDING_AT) return;
    for (const yes of [true, false]) {
      const k = got.filter(([, v]) => v === yes).length;
      if (k < 2 || (neutral && !yes)) continue;
      const hard = isHardAnswer(x, yes);
      // on fewer than half of the days: only the topic itself, so what was said on day 3 ("You felt anxious on 2 of 3
      // days") doesn't turn into its opposite on day 5 ("You felt no anxiety on 3 of 5 days")
      if (k * 2 < got.length && !(topic === 0 && hard && !wantsGood)) continue;
      // the quiet "no" of a question whose "no" means nothing ("didn't poop")
      if (!hard && !neutral && yes !== (x.problemWhen !== "yes")) continue;
      const main = topic === 0;
      // a low mood every single day is not news to give someone, and beside another topic it isn't the thing to lead
      // with: only when there is nothing else to say. The person's own topic on some of the days is told plainly.
      const heavy = hard && MOOD_SUPPORT_IDS.has(id) && (!main || k === got.length);
      const rank = heavy ? 6
        : main && (hard || neutral || (wantsGood && k === got.length)) ? 0
        : main && wantsGood ? 1
        : topic > 0 && hard ? 2
        : hard ? 3
        : main ? 4
        : 5;
      found.push({ f: { kind: "count", id: x.id, yes, k, n: got.length, days: got.map(([date, v]) => ({ date, on: v === yes })) }, rank: rank * 1000 - Math.round((k / got.length) * 100) + order / 100 });
    }
  });
  return found.sort((a, b) => a.rank - b.rank)[0]?.f ?? null;
};

// --- A guess to check ---------------------------------------------------------------------------------------------
/** Asked in the evening about the night before: what a day did to it is in the day before's answers. */
const ABOUT_THE_NIGHT = new Set([
  "slept-enough", "woke-at-night", "felt-recovered", "slow-to-fall-asleep", "woke-too-early", "racing-thoughts-in-bed", "snored-or-gasped",
  "sleep-aid", "night-sweats", "night-pee-2-plus", "bed-before-midnight", "screens-before-bed", "same-wake-time", "no-snooze",
  "child-slept-poorly", "parent-slept-poorly", "pet-restless-night",
]);
/** People drink and smoke on the days they DO see friends (doors.ts, the "drinking" topic), not on the days they don't. */
const IN_COMPANY = new Set(["drank-alcohol", "alcohol-3-plus", "smoked", "smoked-hookah"]);
const guessOf = (target: Tracker, suspect: Tracker, entries: TrackerEntry[]): GuessFinding | null => {
  const targetYes = target.problemWhen === "yes";
  const suspectYes = suspect.problemWhen === "yes" || (idOf(suspect) === "saw-friends" && IN_COMPANY.has(idOf(target)));
  const dayBefore = ABOUT_THE_NIGHT.has(idOf(target)) && !ABOUT_THE_NIGHT.has(idOf(suspect));
  const a = answersOf(target.id, entries), b = answersOf(suspect.id, entries);
  const all: GuessFinding["days"] = [];
  for (const [date, v] of [...a].sort(([x], [y]) => (x < y ? -1 : 1))) {
    const s = b.get(dayBefore ? addDaysIso(date, -1) : date);
    if (s !== undefined) all.push({ date, target: v === targetYes, suspect: s === suspectYes });
  }
  const days = all.slice(-GUESS_DAYS), hard = days.filter((d) => d.target), k = hard.filter((d) => d.suspect).length;
  const calm = days.filter((d) => !d.target), ok = calm.filter((d) => d.suspect).length;
  const every = days.length >= GUESS_AT && hard.length >= 2 && k === hard.length && calm.length >= 1 && ok === 0;
  const leans = days.length >= LEANS.from && hard.length >= LEANS.side && calm.length >= LEANS.side && k >= hard.length * LEANS.with && ok <= calm.length * LEANS.other;
  const holds = every || leans;
  return { kind: "guess", target: target.id, targetYes, suspect: suspect.id, suspectYes, dayBefore, k, n: hard.length, other: { k: ok, n: calm.length }, holds, days };
};
const mayGuess = (x: Tracker) => !HOME_HARM_IDS.has(idOf(x)) && !isSensitiveTrackerTitle(x.title) && !isNeutralQuestion(x);

export const guessFinding = (trackers: Tracker[], entries: TrackerEntry[]): GuessFinding | null => {
  const act = live(trackers).filter(mayGuess), byTemplate = new Map(act.map((x) => [idOf(x), x]));
  const topics = topicIds();
  const found: { f: GuessFinding; rank: number }[] = [];
  act.forEach((target) => {
    const tid = idOf(target);
    if (!tid) return;
    [...getSuspectTemplateIds(tid)].forEach((sid, order) => {
      const suspect = byTemplate.get(sid);
      if (!suspect || suspect.id === target.id || isNaturalPair(tid, sid)) return;
      const at = topics.indexOf(target.id), into = topics.indexOf(suspect.id);
      if (at < 0 && into < 0) return;
      const f = guessOf(target, suspect, entries);
      if (f?.holds) found.push({ f, rank: (at === 0 ? 0 : at > 0 ? 1 : 2) * 1000 - (f.k / f.n - f.other.k / f.other.n) * 500 - f.n * 10 + order / 10 });
    });
  });
  return found.sort((a, b) => a.rank - b.rank)[0]?.f ?? null;
};

// --- What was shown -----------------------------------------------------------------------------------------------
/** "count", "guess:<thing>|<what fell with it>", "link" (the first full one). */
const SHOWN = "memap_findings_shown";
const readShown = (): string[] => { try { const v = JSON.parse(localStorage.getItem(SHOWN) ?? "[]"); return Array.isArray(v) ? v : []; } catch { return []; } };
const addShown = (key: string) => { try { localStorage.setItem(SHOWN, JSON.stringify([...new Set([...readShown(), key])])); } catch { /* shown again, harmless */ } };
const keyOf = (f: EarlyFinding) => (f.kind === "count" ? "count" : `guess:${f.target}|${f.suspect}`);

export type FindingSurface = "done" | "links" | "moment";
/** The day since the start, counted as on every other event (App.tsx), but as of now. */
const dayNow = () => {
  try {
    const start = localStorage.getItem("memap_path_start") ?? localStorage.getItem("memap_first_open")?.slice(0, 10);
    return start ? Math.round((Date.parse(`${isoLocal(new Date())}T00:00:00`) - Date.parse(`${start}T00:00:00`)) / 86_400_000) + 1 : 1;
  } catch { return 1; }
};
/** Shown on the screen: counted once per finding, with the day and nothing about what it says. */
export const markFindingShown = (f: EarlyFinding, surface: FindingSurface, answeredDays: number) => {
  const key = keyOf(f);
  if (readShown().includes(key)) return;
  addShown(key);
  track("finding_shown", { stage: "early", kind: f.kind, answered_days: answeredDays, day: dayNow(), surface });
};
/** The first full link on the screen (on the globe or in Links), once. Someone who saw theirs before this event came
 *  (memap_first_link_seen) is not counted. */
export const markLinkShown = (surface: FindingSurface, answeredDays: number, weak: boolean) => {
  if (readShown().includes("link")) return;
  addShown("link");
  let before: string | null = null;
  try { before = localStorage.getItem("memap_first_link_seen"); } catch { /* counted */ }
  if (before) return;
  track("finding_shown", { stage: "full", kind: "link", answered_days: answeredDays, day: dayNow(), surface, still_early: weak });
};

// --- What to show -------------------------------------------------------------------------------------------------
const hasLinks = (trackers: Tracker[], entries: TrackerEntry[]) => computeCorrelations(live(trackers), entries, 80).some(linkWorthShowing);

/** After the day's answers: a new finding, or null. Each is told there once; Links keeps them. */
export const findingForDone = (trackers: Tracker[], entries: TrackerEntry[]): EarlyFinding | null => {
  const days = countedDays(trackers, entries).length;
  if (days < FINDING_AT || days > EARLY_UNTIL || hasLinks(trackers, entries)) return null;
  const shown = readShown(), guesses = shown.filter((x) => x.startsWith("guess:")).length;
  const guess = guesses < MAX_GUESSES ? guessFinding(trackers, entries) : null;
  if (guess && !shown.includes(keyOf(guess))) return guess;
  // a count after a guess would be a step back
  return guesses === 0 && !shown.includes("count") ? countFinding(trackers, entries) : null;
};
/** For the Links screen until the first link: the guess being checked (the one told last, also when it stopped holding,
 *  so nothing said quietly disappears) and what keeps coming back. */
export const findingsForLinks = (trackers: Tracker[], entries: TrackerEntry[]): EarlyFinding[] => {
  if (countedDays(trackers, entries).length < FINDING_AT) return [];
  const byId = new Map(live(trackers).map((x) => [x.id, x]));
  const last = readShown().filter((x) => x.startsWith("guess:")).map((x) => x.slice(6).split("|")).reverse()
    .map(([a, b]) => { const x = byId.get(a), y = byId.get(b); return x && y ? guessOf(x, y, entries) : null; }).find((x) => !!x && x.k >= 2) ?? null;
  const guess = last?.holds ? last : guessFinding(trackers, entries) ?? last;
  return [guess, countFinding(trackers, entries)].filter((x): x is EarlyFinding => !!x);
};

/** Something early waits in Links (the World's Links tile and "Done for today" lead to it): only until the first link,
 *  one inside an island included (the globe's lines don't count those). */
export const hasEarly = (trackers: Tracker[], entries: TrackerEntry[]): boolean =>
  findingsForLinks(trackers, entries).length > 0 && !hasLinks(trackers, entries);

/** What the person is getting to next: the first finding, then the first links. Null once links can come any day. */
export interface NextGoal { kind: "finding" | "links"; left: number; days: number }
export const nextGoal = (trackers: Tracker[], entries: TrackerEntry[]): NextGoal | null => {
  const days = countedDays(trackers, entries).length;
  if (days < FINDING_AT) return { kind: "finding", left: FINDING_AT - days, days };
  return days < LINKS_AT ? { kind: "links", left: LINKS_AT - days, days } : null;
};
export const goalText = (t: TFunction, g: NextGoal): string => t(g.kind === "finding" ? "early.goal" : "path.next4.linksSoon", { count: g.left });

// --- In words -----------------------------------------------------------------------------------------------------
type TrackerOf = (id: string) => Tracker | undefined;
/** "You felt drained after work on 2 of 3 days" · «2 дня из 3 после работы не остаётся сил». */
export const findingText = (t: TFunction, f: EarlyFinding, of: TrackerOf): string => {
  if (f.kind === "count") {
    const what = answerPast(t, of(f.id), f.yes);
    // "You didn't argue on all 3 days" can mean "on one of them you did": "on any of the 3 days"
    const none = /\b(didn't|wasn't|weren't|couldn't|no|nothing)\b/.test(what);
    return cap(t(f.k < f.n ? "early.count" : none ? "early.countNone" : "early.countAll", { what, k: f.k, n: f.n, count: f.k }));
  }
  const target = answerPast(t, of(f.target), f.targetYes, "cause"), suspect = answerPast(t, of(f.suspect), f.suspectYes);
  const day = f.dayBefore ? "Before" : "";
  if (f.k === f.n && f.n >= 2) return cap(t(f.n === 2 ? `early.guessBoth${day}` : `early.guessAll${day}`, { target, suspect, count: f.n }));
  return cap(t(`early.guessSome${day}`, { target, suspect, k: f.k, count: f.n }));
};
/** The line under it: how long until it can be checked. */
export const findingStatus = (t: TFunction, f: EarlyFinding, answeredDays: number): string => {
  const left = LINKS_AT - answeredDays;
  if (f.kind === "count") return left > 0 ? t("early.countNext", { count: left }) : t("early.countOn");
  // it stopped holding: on one such day it was missing, or it turned up on another day
  if (!f.holds) return t(f.k < f.n ? "early.guessBroke" : "early.guessElse");
  // it holds with misses: the other days are counted beside it
  if (f.k < f.n || f.other.k > 0) return t("early.guessLeans", { k: f.other.k, n: f.other.n });
  return left > 0 ? t("early.guessNext", { count: left }) : t("early.guessOn");
};
