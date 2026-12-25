// Aurora UX step: the Map (Nov 1 2026). Her idea: your life as a world of
// islands. Each life area is an island; every question lands on one by its
// theme (the library cluster it came from, else its category). Weather over
// an island = how often its "hard" answer came this week. Pictures are her
// map set (marketing/brand/map-assets), shipped as small webp files.
import { QUIET_NO } from "./bodyTemplates";
import { getLinkOrder } from "@/lib/linkOrder";
import { Tracker, TrackerEntry } from "@/types/tracker";
import type { TFunction } from "i18next";
import { computeCorrelations, correlationFrame, isHighlySignificant, trackerPolarity, type CorrelationResult } from "@/lib/correlations";
import { getDoorState, isoLocal } from "@/lib/doors";
import { matchTemplateIdByTitle, RELATED_QUESTIONS } from "@/lib/relatedQuestions";
import { HOME_HARM_IDS } from "@/lib/supportLines";
import { LIFE_STREAMS } from "@/lib/lifeStreams";
import { getOwnIslands, LOOKS } from "@/lib/ownIslands";
import { mostlyOf, pairOf, type Mostly } from "@/lib/findingForms";
import { isFree } from "@/lib/plus";

const PICS = new Map(
  Object.entries(import.meta.glob("@/assets/map/*.webp", { eager: true, import: "default" }) as Record<string, string>)
    .map(([path, url]) => [path.split("/").pop()!.replace(".webp", ""), url]),
);
// Her night pack (Nov 2 2026): the same names, drawn for the night sea.
const NIGHT = new Map(
  Object.entries(import.meta.glob("@/assets/map-night/*.webp", { eager: true, import: "default" }) as Record<string, string>)
    .map(([path, url]) => [path.split("/").pop()!.replace(".webp", ""), url]),
);
/** Night on the new screens (classic keeps its own look). */
export const isNightMap = (): boolean =>
  typeof document !== "undefined" &&
  document.documentElement.getAttribute("data-theme") === "aurora" &&
  document.documentElement.getAttribute("data-ui") === "new";
/** A map picture for day or night (the globe loads the other one ahead). */
export const mapPicFor = (name: string, night: boolean): string => (night && NIGHT.get(name)) || PICS.get(name) || "";
export const mapPic = (name: string): string => mapPicFor(name, isNightMap());

export type BuiltinIsland = "me" | "love" | "kids" | "health" | "body" | "pet" | "parents" | "world" | "work" | "mine" | "other";
/** A built-in island, or one she made ("own-…"). */
export type IslandId = BuiltinIsland | `own-${string}`;

export interface IslandDef {
  id: IslandId;
  /** island base picture and what stands on it: [picture, width share, dx, dy] */
  base: string;
  land?: [string, number, number, number][];
  icon: string;
}

export const ISLAND_DEFS: Record<BuiltinIsland, IslandDef> = {
  me: { id: "me", base: "island_plain", land: [["flowering_bush", .4, .02, -.4]], icon: "wellbeing" },
  love: { id: "love", base: "island_plain", land: [["cherry_blossom_tree", .56, .04, -.44]], icon: "love" },
  kids: { id: "kids", base: "island_waterfall", icon: "growth" },
  health: { id: "health", base: "island_lotus", icon: "health" },
  body: { id: "body", base: "island_mountain", icon: "fitness" },
  pet: { id: "pet", base: "island_rocky", land: [["house", .56, .04, -.36]], icon: "pets" },
  parents: { id: "parents", base: "island_plain", land: [["orange_tree", .44, .04, -.46]], icon: "family" },
  world: { id: "world", base: "island_rocky", land: [["city_buildings", .58, 0, -.42], ["lighthouse", .3, .27, -.32]], icon: "travel" },
  // Nov 2 2026 (her ask: old questions onto islands, "если свои, то новый
  // остров… назови сам"): work questions get their own island, and the
  // questions she typed herself live on "My own".
  work: { id: "work", base: "island_rocky", land: [["city_buildings", .58, 0, -.42]], icon: "career" },
  mine: { id: "mine", base: "island_plain", land: [["camping_tent", .5, .02, -.3]], icon: "books" },
  other: { id: "other", base: "island_plain", land: [["palm_trees", .52, .02, -.46]], icon: "hobbies" },
};

export const isOwnIsland = (id: string): id is `own-${string}` => id.startsWith("own-");

/** Picture and icon of any island, hers included. */
export const islandDef = (id: IslandId): IslandDef => {
  if (!isOwnIsland(id)) return ISLAND_DEFS[id] ?? ISLAND_DEFS.other;
  const own = getOwnIslands().find((i) => i.id === id);
  const look = LOOKS[own?.look ?? "grove"] ?? LOOKS.grove;
  return { id, base: look.base, land: look.land, icon: own?.icon ?? "hobbies" };
};

/** The name she sees: built-in names in her language, her own as typed. */
export const islandName = (t: TFunction, id: IslandId): string =>
  isOwnIsland(id) ? getOwnIslands().find((i) => i.id === id)?.name ?? "" : t(`map.island.${id}`);

// Library cluster → island. Trackers made from a library card carry `cluster`.
const CLUSTER: Record<string, BuiltinIsland> = {
  partner: "love", "trending-argued": "love", "trending-wanted-child": "love",
  parenting: "kids", "child-wellbeing": "kids", "trending-yelled": "kids",
  health: "health",
  habits: "body", "trending-alcohol": "body",
  state: "me", "trending-cried": "me", "big-decisions": "me", growth: "me",
  pet: "pet",
  "elderly-parent": "parents",
  "external-events": "world", expat: "world",
};
const CATEGORY: Record<Tracker["category"], BuiltinIsland> = {
  Emotions: "me", Voice: "me", Connections: "love", Social: "love", Health: "health", Body: "body", Curious: "other", Fun: "other",
};
/** Movement lives on Body & habits (her note, Nov 6 2026: choosing "Movement" in
 *  onboarding brought up the Health island — "мужа выбесило"). */
export const BODY_TEMPLATES = new Set(["exercised"]);
export const WORK_TEMPLATES = new Set([
  "burned-out-after-work", "didnt-want-to-work", "worked-overtime", "felt-fulfilled-at-work", "boss-was-difficult",
  "conflict-with-colleague", "wanted-leave-job", "thought-career-change", "long-commute", "dealt-with-paperwork",
  "main-thing-done", "focus-hour", "switched-off-from-work",
]);
const STREAM_OF = new Map(LIFE_STREAMS.flatMap((st) => st.templates.map((tpl) => [tpl.id, st.id] as const)));
const islandCache = new Map<string, IslandId>();

/** Where a question lives. Her move wins; then work questions; then the
 *  library cluster it came from (found by its title when not stored); a
 *  question she typed herself goes to "My own". */
export const islandOf = (t: Tracker): IslandId => {
  if (t.island && (isOwnIsland(t.island) ? getOwnIslands().some((i) => i.id === t.island) : t.island in ISLAND_DEFS)) {
    return t.island as IslandId;
  }
  // a question she typed herself (onboarding, an island, a hunch: ids "…-own") is never matched to a library one by
  // its words: "Had a glass of wine in the evening" went to Body & habits as the alcohol question, "Slept in the same
  // bed" to Health as the sleep one (her decision, Nov 14 2026: her own question lives on "My own", as onboarding says,
  // in both languages; she can move it herself)
  const typed = /-own(-|$)/.test(t.id);
  const key = `${typed ? "own|" : ""}${t.title}|${t.cluster ?? ""}|${t.category}`;
  const hit = islandCache.get(key);
  if (hit) return hit;
  const tpl = typed ? null : matchTemplateIdByTitle(t.title);
  const id: IslandId =
    (tpl && WORK_TEMPLATES.has(tpl) && "work") ||
    (tpl && BODY_TEMPLATES.has(tpl) && "body") ||
    (t.cluster && CLUSTER[t.cluster]) ||
    (tpl && CLUSTER[STREAM_OF.get(tpl) ?? ""]) ||
    (!tpl ? "mine" : CATEGORY[t.category]) ||
    "other";
  islandCache.set(key, id);
  return id;
};

// Where islands sit: on the ball (lon/lat, a tight cluster so several fit in
// view) and on the flat map (in a 370×600 box). Busiest island takes slot 0.
export const SLOTS: { lon: number; lat: number; fx: number; fy: number }[] = [
  { lon: -13, lat: 15, fx: 104, fy: 140 }, { lon: 15, lat: 19, fx: 272, fy: 242 }, { lon: -15, lat: -5, fx: 96, fy: 350 },
  { lon: 15, lat: -3, fx: 272, fy: 446 }, { lon: -1, lat: -22, fx: 104, fy: 520 }, { lon: 32, lat: -22, fx: 276, fy: 560 },
  { lon: -34, lat: 6, fx: 70, fy: 250 }, { lon: 34, lat: 6, fx: 300, fy: 130 }, { lon: 0, lat: 33, fx: 190, fy: 60 },
];

export type Weather = "storm" | "clouds" | "sun" | null;

export interface Island {
  id: IslandId;
  def: IslandDef;
  trackerIds: string[];
  weather: Weather;
  /** hard days / answered days, the last 7 days (the weather) */
  hardDays: number;
  answeredDays: number;
  /** the same for this calendar week, since Monday (her note, Nov 8 2026: "называть календарные") */
  weekHard: number;
  weekAnswered: number;
  /** this calendar week's answered days: date → hard */
  weekDays: Record<string, boolean>;
  /** this week against her own last four (null until two of them have answers) */
  usual: "rougher" | "usual" | "calmer" | null;
  /** the question that came up most this week, and on how many days */
  top: { trackerId: string; days: number } | null;
  /** this week's hard answers by question, most first: why the weather is what it is */
  hardBy: { trackerId: string; days: number }[];
  /** stormy in one of the four weeks before (a calm week now = a rainbow) */
  wasStormy: boolean;
  slot: (typeof SLOTS)[number];
}

/** k of n: the second question came on k of the n days the first one did
 *  (lag 1: the next day). First/second are tracker ids, in reading order.
 *  firstYes false: the days WITHOUT the first (her note, Nov 6 2026: "no walk →
 *  tired" read as "walk → tired"); secondYes false: the second did NOT come.
 *  other: the second (that same answer) on the rest of the days. */
export interface Route { a: IslandId; b: IslandId; k: number; n: number; first: string; second: string; nextDay: boolean; firstYes: boolean; secondYes: boolean; other: { k: number; n: number }; /** the counted answer is a hard one (red), a good one (green), or neither */ secondHard: boolean | null;
  /** "mostly" / "almost only" on such days (findingForms.ts, her pick Nov 11 2026), or the plain form */ mostly?: Mostly | null;
  /** the same day, and the person has not said which comes first: no order is claimed ("Mostly the same days";
   *  her pick, Nov 12 2026, linkOrder.ts) */ together?: boolean;
  /** proved (linkProof.ts), but on fewer than 15 shared days, so its numbers may still move: it says so everywhere it is counted (Dec 24 2026) */ early?: boolean }

/** A pattern as she reads it. Together (phi > 0): "with A → B". Apart (phi < 0):
 *  the second is told by its hard answer, as a hard day is (WORLD-BIBLE): "without
 *  a walk → tired", "anxious → not slept enough". k of n counts those days; other
 *  counts the same second answer on the rest. */
/** Same day, which one goes first by the app's list of what may lead to what: true = b may lead to a (b first),
 *  false = a may lead to b, null = nothing to go by. When the list says nothing (or both ways), a feeling goes
 *  second, as what came of the day: "On days you see friends, you feel happy", never "On days you feel happy, you
 *  see friends" (Nov 12 2026: the order had been left to random ids, so it could read backwards). */
const causeFirst = (a: Tracker, b: Tracker): boolean | null => {
  const ta = matchTemplateIdByTitle(a.title), tb = matchTemplateIdByTitle(b.title);
  if (ta && tb) {
    const aToB = (RELATED_QUESTIONS[tb] ?? []).includes(ta), bToA = (RELATED_QUESTIONS[ta] ?? []).includes(tb);
    if (aToB !== bToA) return bToA;
  }
  const fa = a.category === "Emotions", fb = b.category === "Emotions";
  return fa === fb ? null : fa;
};
export const linkOf = (c: CorrelationResult) => {
  // same day: her topic's question goes second, as the thing explained ("Short night →
  // migraine", not "Migraine → short night"; Nov 6 2026)
  const door = getDoorState(), lead = new Set(door ? [door.trackerId, ...(door.extra ?? []).map((x) => x.trackerId)] : []);
  // same day, neither or both her topic: one fixed order, so the Links list, the island, the week report and
  // the PDF all say it the same way round (QA re-check, Nov 9 2026: the PDF said it reversed)
  const leadA = lead.has(c.trackerA.id), leadB = lead.has(c.trackerB.id);
  // neither her topic: the app's list of what may lead to what puts the likely cause first ("drained after work"
  // before "arguments"; Nov 11 2026, for "You mostly argue… on days you feel drained after work"); else a fixed order
  const graph = causeFirst(c.trackerA, c.trackerB);
  // the same day: the app can't tell which came first (her example, Nov 12 2026: drained after work could follow a
  // morning argument). The person's own answer sets the order; without it the words claim none (together), and the
  // order above only decides which side the sentence starts from.
  const chosen = c.lag === 0 ? getLinkOrder(c.trackerA.id, c.trackerB.id) : null;
  const ordered = chosen === c.trackerA.id || chosen === c.trackerB.id;
  const flip = c.lag === -1 || (c.lag === 0 && (ordered ? chosen === c.trackerB.id : leadA !== leadB ? leadA : graph !== null ? graph : c.trackerA.id > c.trackerB.id));
  const together = c.lag === 0 && !ordered;
  const second0 = flip ? c.trackerA : c.trackerB;
  const secondYes = c.phi >= 0 || trackerPolarity(second0) !== "good";
  const firstYes = c.phi >= 0 || !secondYes;
  const { bothYes, aYesBNo, aNoBYes, bothNo } = c.counts;
  const cell = (a: boolean, b: boolean) => (a ? (b ? bothYes : aYesBNo) : b ? aNoBYes : bothNo);
  // in reading order: the first is A, or B when B came the day before
  const at = (f: boolean, s: boolean) => (flip ? cell(s, f) : cell(f, s));
  const k = at(firstYes, secondYes), ok = at(!firstYes, secondYes);
  const pol = trackerPolarity(second0);
  const secondHard = pol === "neutral" ? null : secondYes === (pol === "bad");
  const first = flip ? c.trackerB : c.trackerA, n = k + at(firstYes, !secondYes), other = { k: ok, n: ok + at(!firstYes, !secondYes) };
  const nextDay = c.lag !== 0;
  // "mostly on such days" when it passes her numbers (findingForms.ts); the plain form otherwise
  const mostly = mostlyOf({ first: first.id, second: second0.id, firstYes, secondYes, nextDay, k, n, other, secondHard }, first, second0);
  return { first, second: second0, firstYes, secondYes, secondHard, nextDay, k, n, other, mostly, together, early: c.stage !== "stable" };
};

/** Links in the order that tells her most (persona walks, Nov 9 2026: "stress → overtime" led while
 *  "overtime → a short night" sat 6th): into her own topics first, then out of them, a next-day link
 *  before a same-day one; within that, the engine's own order (strength). */
export const rankLinks = (cs: CorrelationResult[]): CorrelationResult[] => {
  // her main topic weighs most, then her other picked topics; a next-day link before a same-day one (Nov 9 2026:
  // "after a fight you sleep under 7 hours" over "on stressful days you fight"; migraine links over
  // "the child slept badly → you slept less")
  const door = getDoorState(), main = door?.trackerId, extra = new Set((door?.extra ?? []).map((x) => x.trackerId));
  // a link whose result comes on most other days too says little ("anxious → 4+ hours on screens, other days
  // 3 of 5"): it goes down the list
  const score = (c: CorrelationResult) => { const l = linkOf(c); const flat = l.other.n > 0 && l.other.k / l.other.n > 0.5; return (l.second.id === main ? 8 : 0) + (l.first.id === main ? 6 : 0) + (extra.has(l.second.id) ? 3 : 0) + (extra.has(l.first.id) ? 2 : 0) + (l.nextDay ? 2 : 0) - (flat ? 9 : 0); };
  return cs.map((c, i) => ({ c, i, s: score(c) })).sort((a, b) => b.s - a.s || a.i - b.i).map((x) => x.c);
};

/** Days needed on each side of a link (QA, Nov 8 2026: "4 of 4 times, on other days 0 of 3" and "1 of 2"
 *  proved nothing, and they are claims about her health). */
export const LINK_MIN_SIDE = 5;
/** How many links are kept (was 12, Nov 11 2026: with many questions a weaker link to her own topic dropped out
 *  behind strong ones between side questions; now every link worth showing stays, her topics first). */
export const LINKS_TOP = 80;
/** Worth showing as a link. That it isn't chance is decided before (linkProof.ts); here only what makes sense to tell.
 *  Against intuition (a good thing before a hard one, a hard thing before a good one) only when it held many times. */
export const linkWorthShowing = (c: CorrelationResult): boolean => {
  if (c.phi === 0) return false;
  // a 2-week test has its own result screen; as a link it read as a double negative
  // ("When you answer “no” to “Walk for 20 minutes”")
  if (isTestQuestion(c.trackerA) || isTestQuestion(c.trackerB)) return false;
  const l = linkOf(c);
  if (l.n < LINK_MIN_SIDE || l.other.n < LINK_MIN_SIDE) return false;
  // a side told by its absence is only ever a good thing that was missing ("no workout", "short night"): never the
  // absence of a hard or a neutral thing (her note, Nov 10 2026: "Not drained → back pain the next day" — "что это
  // вообще за вопрос такой? … явно что-то не так"; the same with "No wish to quit → …"). Such pairs (drained days
  // had less back pain) say nothing a person can use, and with this many pairs they are mostly chance.
  if (!l.firstYes && trackerPolarity(l.first) !== "good") return false;
  if (!l.secondYes && trackerPolarity(l.second) !== "good") return false;
  // never her own drinking, stress or sleep before a partner shouting or saying hurtful things (Refuge: only the
  // abuser is to blame; Nov 9 2026). What it does to her after is still shown.
  const home = (t: Tracker) => HOME_HARM_IDS.has(matchTemplateIdByTitle(t.title) ?? "");
  if (home(l.second) && !home(l.first)) return false;
  // against intuition: only strong, and over twice the usual days (persona walk, Nov 9 2026: "when you're NOT
  // lonely with your partner, you always fight the next day — 6 of 6")
  if (correlationFrame(trackerPolarity(c.trackerA), trackerPolarity(c.trackerB), c.phi) === "unexpected") return c.stage === "stable" && isHighlySignificant(c.chiSquare) && l.n >= LINK_MIN_SIDE * 2;
  return true;
};

/** A hard day's answer, the same rule as the lighthouses (WORLD-BIBLE, Nov 5
 *  2026): YES to a hard question, NO to a good one ("Slept 7+ hours?" — no). */
export const isHardAnswer = (t: Tracker, value: unknown): boolean => !isTestQuestion(t) && !isNeutralQuestion(t) && typeof value === "boolean" && value === (t.problemWhen === "yes") && !QUIET_NO.has(matchTemplateIdByTitle(t.title) ?? "");
/** A wish or a decision ("Wanted to quit", "Wanted a child"): no good or bad
 *  answer, so never a hard day; drawn in neutral indigo (Nov 6 2026). */
export const isNeutralQuestion = (t: Tracker): boolean => trackerPolarity(t) === "neutral";
/** A week's test asks "Did you…?" (src/lib/experiments.ts): a "no" there means
 *  she didn't try it that day, not that the day was hard. */
export const isTestQuestion = (t: Tracker) => t.id.endsWith("-test");

/** The islands that have questions, busiest first, with this week's
 *  weather. Honest weather (plan §3.5, Nov 2 2026): no weather before 3 answered days;
 *  3+ hard days = often (storm), 1-2 = sometimes (clouds), 0 = calm. A hard day on an
 *  island (Nov 8 2026, QA: one hard answer made every day stormy): her topic's question
 *  was hard there, or at least half of that day's answers there were hard. */
export const buildIslands = (trackers: Tracker[], entries: TrackerEntry[]): Island[] => {
  const door = getDoorState(), lead = new Set(door ? [door.trackerId, ...(door.extra ?? []).map((x) => x.trackerId)] : []);
  const live = trackers.filter((t) => !t.archived && t.source !== "play");
  const groups = new Map<IslandId, Tracker[]>();
  for (const t of live) {
    const id = islandOf(t);
    groups.set(id, [...(groups.get(id) ?? []), t]);
  }
  const dayStart = (back: number) => {
    const d = new Date();
    d.setDate(d.getDate() - back);
    return isoLocal(d);
  };
  for (const own of getOwnIslands()) if (!groups.has(own.id)) groups.set(own.id, []);
  const list = [...groups.entries()].map(([id, ts]) => {
    const byId = new Map(ts.map((t) => [t.id, t]));
    // hard/answered days per week, week 0 = the last 7 days
    const weeks = Array.from({ length: 5 }, () => ({ answered: new Set<string>(), hard: new Set<string>() }));
    const topCount = new Map<string, number>();
    // each day on this island: answers that can be hard, hard ones, her topic hard
    const perDay = new Map<string, { a: number; h: number; main: boolean }>();
    for (const e of entries) {
      const t = byId.get(e.trackerId);
      if (!t) continue;
      const d = perDay.get(e.date) ?? { a: 0, h: 0, main: false };
      if (!isNeutralQuestion(t) && !isTestQuestion(t)) d.a++;
      if (isHardAnswer(t, e.value)) {
        d.h++;
        if (lead.has(t.id)) d.main = true;
        if (e.date <= dayStart(0) && e.date >= dayStart(6)) topCount.set(t.id, (topCount.get(t.id) ?? 0) + 1);
      }
      perDay.set(e.date, d);
    }
    // the same last 7 days as the weather (QA re-check, Nov 9 2026: on a Monday the line said "0 hard days out of 0" under a storm)
    const from7 = dayStart(6);
    const cal = { answered: 0, hard: 0 };
    const weekDays: Record<string, boolean> = {};
    for (const [date, d] of perDay) {
      const hardDay = d.main || (d.a > 0 && d.h * 2 >= d.a);
      for (let w = 0; w < 5; w++) {
        if (date > dayStart(w * 7) || date < dayStart(w * 7 + 6)) continue;
        weeks[w].answered.add(date);
        if (hardDay) weeks[w].hard.add(date);
      }
      if (date >= from7 && date <= dayStart(0) && d.a > 0) { cal.answered++; if (hardDay) cal.hard++; weekDays[date] = hardDay; }
    }
    const now = weeks[0];
    const weather: Weather = now.answered.size < 3 ? null : now.hard.size >= 3 ? "storm" : now.hard.size >= 1 ? "clouds" : "sun";
    const past = weeks.slice(1).filter((w) => w.answered.size >= 3);
    let usual: Island["usual"] = null;
    if (past.length >= 2 && now.answered.size >= 3) {
      const avg = past.reduce((sum, w) => sum + w.hard.size, 0) / past.length;
      usual = now.hard.size > avg + 1 ? "rougher" : now.hard.size < avg - 1 ? "calmer" : "usual";
    }
    const best = [...topCount.entries()].sort((x, y) => y[1] - x[1])[0];
    const wasStormy = past.some((w) => w.hard.size >= 3);
    return {
      id, def: islandDef(id), trackerIds: ts.map((t) => t.id), weather,
      hardDays: now.hard.size, answeredDays: now.answered.size, weekHard: cal.hard, weekAnswered: cal.answered, weekDays, usual,
      top: best ? { trackerId: best[0], days: best[1] } : null, wasStormy,
      hardBy: [...topCount].sort((x, y) => y[1] - x[1]).map(([trackerId, days]) => ({ trackerId, days })),
    };
  });

  list.sort((x, y) => y.trackerIds.length - x.trackerIds.length);
  return list.map((x, i) => ({ ...x, slot: SLOTS[i % SLOTS.length] }));
};

/** Which link stays open in the free version (MeMap Plus, Dec 25 2026): the first one found, kept by its two questions. */
const FREE_LINK = "memap_free_link";
/** The links this person can open: all of them, or in the free version the first one found. If that one no longer holds,
 *  the strongest one found now takes its place. `choose` off = only look (a list of one year or one island must not pick). */
export const openLinks = (found: CorrelationResult[], choose = true): CorrelationResult[] => {
  let mine: string | null = null;
  try { mine = localStorage.getItem(FREE_LINK); } catch { /* chosen again */ }
  if (choose && found.length > 0 && !found.some((c) => pairOf(c) === mine)) {
    mine = pairOf(rankLinks(found)[0]);
    try { localStorage.setItem(FREE_LINK, mine); } catch { /* chosen again next time */ }
  }
  return isFree() ? found.filter((c) => pairOf(c) === mine) : found;
};
/** Every link found in all the answers. */
export const foundLinks = (trackers: Tracker[], entries: TrackerEntry[]): CorrelationResult[] =>
  computeCorrelations(trackers.filter((x) => !x.archived && x.source !== "play"), entries, LINKS_TOP).filter(linkWorthShowing);
/** The links to show: what every screen lists, draws and tells. */
export const shownLinks = (trackers: Tracker[], entries: TrackerEntry[]): CorrelationResult[] => openLinks(foundLinks(trackers, entries));

/** Sea routes: the strongest link found between questions on two different islands. */
export const buildRoutes = (trackers: Tracker[], entries: TrackerEntry[], islands: Island[]): Route[] => {
  const where = new Map<string, IslandId>();
  for (const isl of islands) for (const id of isl.trackerIds) where.set(id, isl.id);
  const seen = new Set<string>();
  const out: Route[] = [];
  for (const c of rankLinks(shownLinks(trackers, entries))) {
    const l = linkOf(c);
    // islands in reading order: the first question's island, then the second's
    const a = where.get(l.first.id), b = where.get(l.second.id);
    if (!a || !b || a === b) continue;
    const key = [a, b].sort().join("|");
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ a, b, k: l.k, n: l.n, first: l.first.id, second: l.second.id, nextDay: l.nextDay, firstYes: l.firstYes, secondYes: l.secondYes, secondHard: l.secondHard, other: l.other, mostly: l.mostly, together: l.together, early: l.early });
  }
  // every pair of islands with a link gets its route (her note, Nov 14 2026: only some were drawn); a route's sheet lists
  // all the links of that pair; ten at most so the ball never turns into a web
  return out.slice(0, 10);
};

/** The strongest link with both questions on the same island, one per island
 *  (board 75, Nov 6 2026): drawn as a dotted loop on that island. */
/** How many cards the Links list shows: one per thing a link is about (its second answer, in her order), the same
 *  grouping as FindingsView. The World tile, the invite and the old users' tour say this number (Nov 14 2026: the tile
 *  said 9 beside a list of 5 cards and a globe showing 1). */
export const linkCardCount = (trackers: Tracker[], entries: TrackerEntry[]): number =>
  isFree() ? foundLinks(trackers, entries).length : new Set(foundLinks(trackers, entries)
    .map((c) => { const l = linkOf(c); return `${l.second.id}|${l.secondYes}`; })).size;

export const buildInnerLinks = (trackers: Tracker[], entries: TrackerEntry[], islands: Island[]): Map<IslandId, Route> => {
  const where = new Map<string, IslandId>();
  for (const isl of islands) for (const id of isl.trackerIds) where.set(id, isl.id);
  const out = new Map<IslandId, Route>();
  for (const c of openLinks(computeCorrelations(trackers, entries, 24).filter(linkWorthShowing), false)) {
    const a = where.get(c.trackerA.id), b = where.get(c.trackerB.id);
    if (!a || a !== b || out.has(a)) continue;
    const l = linkOf(c);
    out.set(a, { a, b: a, k: l.k, n: l.n, first: l.first.id, second: l.second.id, nextDay: l.nextDay, firstYes: l.firstYes, secondYes: l.secondYes, secondHard: l.secondHard, other: l.other, mostly: l.mostly, together: l.together, early: l.early });
  }
  return out;
};

/** The links drawn as bridges (her note, Nov 3 2026: when is it a bridge,
 *  when a line?): strongest first, at most one per island (an island can
 *  sit beside one neighbour), at most `max`. Every other link lives in the
 *  island sheets. */
export const bridgesOf = (routes: Route[], max = 3): Route[] => {
  const used = new Set<IslandId>(), out: Route[] = [];
  for (const r of [...routes].sort((x, y) => y.k - x.k)) {
    if (out.length >= max) break;
    if (used.has(r.a) || used.has(r.b)) continue;
    used.add(r.a); used.add(r.b); out.push(r);
  }
  return out;
};
