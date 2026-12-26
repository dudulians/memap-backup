// Reports from her days. A4 pages drawn on a canvas, made into a PDF (src/lib/pdfImages.ts).
// v95 (Nov 7 2026), her notes: "только один вопрос основной, да ещё и какой-то ненужный";
// "в старом стиле"; "подробную версию, где будет прям всё, и какую-то справку"; "по
// дефолту всё идёт, но можно какие-то вопросы отжать, чтоб не попадали, но и связи тоже".
//   - Every question with answers in the period goes in. The ones unticked in the sheet
//     stay out, and so do their links: links are counted only between the questions in.
//   - Two kinds: short (one page) and full (everything); the last 4 weeks, 3 months, or any month.
//   - For a screen every day is a filled dot; for paper the good ones are rings.
//   - The app's look: a hard answer rose red, a good one green, a neutral one indigo,
//     days as dots, calendars with weekdays and dates; Manrope, soft graphite text.
// For a specialist: the planet, her name if she adds it. For herself: her islands, treasures on their days.
// Plain words, nothing the reader has to learn. "Patterns, not a diagnosis."
import i18n from "@/lib/i18n";
import { isColorBlind } from "@/lib/colorBlind";
import { testNameOf } from "@/lib/testWords";
import type { Tracker, TrackerEntry } from "@/types/tracker";
import type { Note } from "@/lib/notes";
import { islandOf, isHardAnswer, isNeutralQuestion, isTestQuestion, linkOf, linkWorthShowing, LINKS_TOP, mapPicFor, openLinks, rankLinks, type IslandId } from "@/lib/islands";
import { linkCount, linkHead, linkNumbers } from "@/lib/linkText";
import { answerPhrase, templateIdOf } from "@/lib/answerPhrases";
import { computeCorrelations, linksWithin, type CorrelationResult } from "@/lib/correlations";
import { localizeTrackerAdvice, localizeTrackerTitle } from "@/lib/trackerLocalize";
import { getDoorState, isoLocal } from "@/lib/doors";
import { ASPECT, art, artOf, islandEvenings } from "@/lib/globeArt";
import { ITEMS, keptTreasures } from "@/lib/growth";
import { EXPERIMENT_DAYS, experimentDay, experimentOver, experimentResult, getExperiments, verdictOf } from "@/lib/experiments";
import { doneActions } from "@/lib/actionLog";
import { reasonLines } from "@/lib/reasons";
import { ruleKeyOf } from "@/lib/rules";
import planetDay from "@/assets/globe/planet-day.webp";
import { formatDate } from "@/lib/dateFormat";

export type Audience = "doctor" | "therapist" | "coach" | "me";
export type ReportKind = "short" | "full";
export type ReportPeriod = number | string;
/** The islands each reader sees first (all questions still go in). */
const AUDIENCE_ORDER: Record<Audience, IslandId[]> = {
  doctor: ["health", "body", "me"],
  therapist: ["me", "love", "kids", "parents", "work", "health"],
  coach: ["work", "body", "health", "me"],
  me: [],
};

export interface ReportInput {
  trackers: Tracker[];
  entries: TrackerEntry[];
  notes: Note[];
  audience: Audience;
  kind: ReportKind;
  /** the questions that go in (ticked in the sheet) */
  ids: string[];
  /** no longer used (Nov 8 2026: no main questions in the report) */
  mainIds?: string[];
  /** the last so many days, or a month ("2026-11") */
  days: ReportPeriod;
  withNotes: boolean;
  /** for paper: good days as rings, so black and white tells them from the hard ones; on a screen every day is filled
   *  (her note, Dec 26 2026: the empty circles annoy) */
  print?: boolean;
  /** her name on a specialist's report (optional, kept nowhere) */
  name?: string;
  /** "Your migraine days": the first main calendar's title in her version */
  daysLabel?: string;
}

export const REPORT_PX = { w: 1240, h: 1754 };
const PX = REPORT_PX;
const M = 92, SPAN = PX.w - 2 * M, BOTTOM = PX.h - M - 50;
const FONT = "'MeMap Sans', Manrope, system-ui, sans-serif";
// the app's new look (src/index.css, html[data-ui="new"][data-theme="aurora-light"])
const INK = "#3A3F4E", SOFT = "#6B7184", FAINT = "#b9bdca", LINE = "rgba(58,63,78,.12)";
// red and green as in the app, her pick E (Nov 12 2026), in colour-blind mode orange and sky blue
// (colorBlind.ts), set when a report is drawn
const NEUTRAL = "#6272da", NEUTRAL_NO = "#c9cef3", NONE = "#e7e9ef";
let HARD = "#e16096", GOOD = "#42bd98", GOOD_INK = "#0e3b2f", RINGS = false;
const setReportColors = (print: boolean) => {
  // rings on paper: printed in black and white, berry and mint turn the same grey (her yes, Nov 12 2026); in
  // colour-blind mode too, with orange and sky blue, as in the app
  RINGS = print || isColorBlind();
  [HARD, GOOD, GOOD_INK] = isColorBlind() ? ["#d55e00", "#56b4e9", "#0b3a57"] : ["#e16096", "#42bd98", "#0e3b2f"];
};
/** A day's dot: filled, or a ring for a good day on paper and in colour-blind mode. */
const disc = (g: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string) => {
  g.beginPath(); g.arc(x, y, RINGS && fill === GOOD ? r - Math.max(1.5, r * 0.14) : r, 0, Math.PI * 2);
  if (RINGS && fill === GOOD) { g.strokeStyle = fill; g.lineWidth = Math.max(3, r * 0.28); g.stroke(); } else { g.fillStyle = fill; g.fill(); }
};

const ru = () => !!i18n.language?.startsWith("ru");
const locale = () => (ru() ? "ru-RU" : "en-GB");
const dayList = (n: ReportPeriod): string[] => typeof n === "string" ? monthDays(n) : Array.from({ length: n }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - (n - 1 - i)); return isoLocal(d); });
/** A month's days, up to today. */
const monthDays = (m: string): string[] => {
  const y = +m.slice(0, 4), mo = +m.slice(5, 7), today = isoLocal(new Date());
  return Array.from({ length: new Date(y, mo, 0).getDate() }, (_, i) => `${m}-${String(i + 1).padStart(2, "0")}`).filter((d) => d <= today);
};
/** The months with an answer in them, the newest first. */
export const reportMonths = (trackers: Tracker[], entries: TrackerEntry[]): string[] => { const now = isoLocal(new Date()), ids = new Set(trackers.filter(reportable).map((q) => q.id)); return [...new Set(entries.filter((e) => e.date <= now && ids.has(e.trackerId)).map((e) => e.date.slice(0, 7)))].sort().reverse(); };
const date = (iso: string) => new Date(iso + "T00:00:00");
const fmt = (iso: string, year = false) => formatDate(date(iso), locale(), { day: "numeric", month: "short", ...(year ? { year: "numeric" } : {}) });
/** "13 October – 9 November 2026" / «13 октября – 9 ноября 2026» (QA, Nov 8 2026: «13 окт. 2026 г. – 9 нояб. 2026 г.») */
const span = (a: string, b: string): { from: string; to: string } => {
  const dm = (iso: string) => formatDate(date(iso), locale(), { day: "numeric", month: "long" });
  const ya = date(a).getFullYear(), yb = date(b).getFullYear();
  return { from: ya === yb ? dm(a) : `${dm(a)} ${ya}`, to: `${dm(b)} ${yb}` };
};
const load = (src: string) => new Promise<HTMLImageElement | null>((res) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src; });
const title = (q: Tracker) => localizeTrackerTitle(q.title);

/** A wish, a decision or a test: no good or bad answer. */
const neutralQ = (q: Tracker) => isNeutralQuestion(q) || isTestQuestion(q);
/** An answer's colour, by what it means (as in the app). */
const tone = (q: Tracker, v: unknown): string => v === undefined ? NONE : neutralQ(q) ? (v === true ? NEUTRAL : NEUTRAL_NO) : isHardAnswer(q, v) ? HARD : GOOD;
const toneInk = (fill: string): string => (fill === GOOD ? GOOD_INK : fill === NEUTRAL_NO ? INK : "#fff");

const wrap = (g: CanvasRenderingContext2D, text: string, max: number): string[] => {
  const out: string[] = []; let line = "";
  for (const w of text.split(/\s+/)) {
    if (!w) continue;
    const tryL = line ? `${line} ${w}` : w;
    if (g.measureText(tryL).width > max && line) { out.push(line); line = w; } else line = tryL;
  }
  if (line) out.push(line);
  return out;
};
const fit = (g: CanvasRenderingContext2D, s: string, max: number) => {
  if (g.measureText(s).width <= max) return s;
  let x = s; while (x.length > 3 && g.measureText(x + "…").width > max) x = x.slice(0, -1);
  return x.trimEnd() + "…";
};

// --- which questions, in which order (the sheet uses these too) -------------------
// a 2-week test's own question isn't one of her questions for a doctor (QA, Nov 8 2026)
const reportable = (x: Tracker) => !x.archived && x.source !== "play" && x.answerType === "boolean" && !x.id.endsWith("-test");
const orderIslands = (audience: Audience, isles: IslandId[]): IslandId[] => {
  const first = AUDIENCE_ORDER[audience].filter((i) => isles.includes(i));
  return [...first, ...isles.filter((i) => !first.includes(i))];
};
/** Her questions with answers in the period, grouped by island, the reader's islands
 *  first; each with how many days it was answered. */
export const reportQuestions = (trackers: Tracker[], entries: TrackerEntry[], days: ReportPeriod, audience: Audience): { island: IslandId; qs: { q: Tracker; answered: number }[] }[] => {
  const ds = dayList(days), first = ds[0], last = ds[ds.length - 1];
  const count = new Map<string, number>();
  for (const e of entries) if (e.date >= first && e.date <= last) count.set(e.trackerId, (count.get(e.trackerId) ?? 0) + 1);
  const live = trackers.filter((x) => reportable(x) && (count.get(x.id) ?? 0) > 0).sort((a, b) => (a.sortIndex ?? 0) - (b.sortIndex ?? 0));
  const isles: IslandId[] = []; for (const q of live) { const i = islandOf(q); if (!isles.includes(i)) isles.push(i); }
  return orderIslands(audience, isles).map((island) => ({ island, qs: live.filter((q) => islandOf(q) === island).map((q) => ({ q, answered: count.get(q.id) ?? 0 })) }));
};
/** Her topics from onboarding: the first one and the others picked with it. */
export const reportMainIds = (): string[] => {
  const door = getDoorState();
  if (!door) return [];
  return [...new Set([door.trackerId, ...(door.extra ?? []).map((e) => e.trackerId)])];
};

// --- the page machinery ----------------------------------------------------------
class Pages {
  pages: HTMLCanvasElement[] = [];
  g!: CanvasRenderingContext2D;
  y = 0;
  constructor() { this.add(); }
  add() {
    const c = document.createElement("canvas"); c.width = PX.w; c.height = PX.h;
    this.g = c.getContext("2d")!; this.g.fillStyle = "#fff"; this.g.fillRect(0, 0, PX.w, PX.h);
    this.g.textBaseline = "alphabetic"; this.g.textAlign = "left";
    this.pages.push(c); this.y = M;
  }
  room(h: number) { if (this.y + h > BOTTOM) this.add(); }
  text(s: string, size: number, weight: number, color: string, x = M, align: CanvasTextAlign = "left") {
    const g = this.g; g.font = `${weight} ${size}px ${FONT}`; g.fillStyle = color; g.textAlign = align; g.fillText(s, x, this.y); g.textAlign = "left";
  }
  /** a heading never stays alone at the bottom: it takes room for what follows */
  heading(s: string, next = 60) {
    this.room(110 + next); this.y += 60; this.text(s, 34, 800, INK); this.y += 44;
  }
  /** a small grey label over a block */
  label(s: string) { this.text(s.toUpperCase(), 20, 800, SOFT); }
}

// --- what every version counts ----------------------------------------------------
interface Data {
  days: string[]; first: string; last: string;
  qs: Tracker[];
  vals: Map<string, Map<string, unknown>>;
  answeredDays: number;
  pairs: CorrelationResult[];
}
const collect = (r: ReportInput): Data => {
  // the period starts at her first answer when that's later (QA: "Answered on 59 of 91 days" for 59 days of answers)
  const all = dayList(r.days);
  const firstAnswer = r.entries.filter((e) => r.ids.includes(e.trackerId) && e.date >= all[0]).reduce<string | null>((m, e) => (m === null || e.date < m ? e.date : m), null);
  // today not answered yet isn't a missed day (QA re-check, Nov 9 2026: "59 of 60" for someone who never missed one)
  const today = isoLocal(new Date());
  const todayIn = r.entries.some((e) => e.date === today && r.ids.includes(e.trackerId));
  const days = (firstAnswer ? all.filter((d) => d >= firstAnswer) : all).filter((d) => todayIn || d !== today || all.length === 1), first = days[0], last = days[days.length - 1];
  const inPeriod = r.entries.filter((e) => e.date >= first && e.date <= last);
  const vals = new Map<string, Map<string, unknown>>();
  for (const e of inPeriod) { if (!vals.has(e.trackerId)) vals.set(e.trackerId, new Map()); vals.get(e.trackerId)!.set(e.date, e.value); }
  const ids = new Set(r.ids);
  const groups = reportQuestions(r.trackers, r.entries, r.days, r.audience);
  const qs = groups.flatMap((gr) => gr.qs.map((x) => x.q)).filter((q) => ids.has(q.id));
  const answeredDays = new Set(inPeriod.filter((e) => ids.has(e.trackerId)).map((e) => e.date)).size;
  // links only between the questions that go in
  // every link worth showing (was the 6 strongest: her note, Nov 12 2026, "так у нас вроде для этого и есть полный репорт")
  // the same links as in the app (proved on every answer so far, linkProof.ts), in this period's own numbers (Dec 24 2026)
  const mine = r.entries.filter((e) => ids.has(e.trackerId));
  const pairs = rankLinks(openLinks(linksWithin(computeCorrelations(qs, mine, LINKS_TOP), mine.filter((e) => e.date >= first && e.date <= last)).filter(linkWorthShowing), false));
  return { days, first, last, qs, vals, answeredDays, pairs };
};
/** A link as the app says it (her note, Nov 9 2026: no "When you…" sentences): the headline, and its
 *  count drawn under it in grey. */
const linkLine = (c: CorrelationResult) => {
  const l = linkOf(c);
  const route = { ...l, a: "other" as const, b: "other" as const, first: l.first.id, second: l.second.id };
  const of = (id: string) => (id === l.first.id ? l.first : l.second);
  return { a: l.first, b: l.second, head: linkHead(i18n.t, route, of), count: linkCount(i18n.t, route) };
};
/** One question in the period: its answers, "yes" days, hard days. */
const countsOf = (data: Data, q: Tracker) => {
  const v = data.vals.get(q.id) ?? new Map<string, unknown>();
  const ans = data.days.filter((d) => v.has(d));
  return { v, ans, yes: ans.filter((d) => v.get(d) === true).length, hard: neutralQ(q) ? 0 : ans.filter((d) => isHardAnswer(q, v.get(d))).length };
};
const capFirst = (x: string) => x.charAt(0).toLocaleUpperCase() + x.slice(1);
/** What hurt or bothered most, then the good things most often missing: the first of them leads page 1. */
const hardTops = (data: Data) => {
  const rows = data.qs.filter((q) => !neutralQ(q)).map((q) => ({ q, ...countsOf(data, q) }));
  // the reason she came first: her main topic, then her other picked topics (persona walk, Nov 9 2026: a
  // migraine report opened with racing thoughts and had no migraine calendar)
  const door = getDoorState();
  const rank = (q: Tracker) => (q.id === door?.trackerId ? 0 : (door?.extra ?? []).some((x) => x.trackerId === q.id) ? 1 : 2);
  const byHard = (x: typeof rows[number], y: typeof rows[number]) => rank(x.q) - rank(y.q) || y.hard - x.hard || y.hard / y.ans.length - x.hard / x.ans.length;
  return { rows, bad: rows.filter((r) => r.hard > 0 && r.q.problemWhen === "yes").sort(byHard), missed: rows.filter((r) => r.hard > 0 && r.q.problemWhen !== "yes").sort(byHard) };
};

// --- days as dots ------------------------------------------------------------------
const strip = (p: Pages, data: Data, q: Tracker, x0: number, w: number, maxR = 10) => {
  const v = data.vals.get(q.id) ?? new Map(), step = w / data.days.length, rr = Math.max(2.2, Math.min(maxR, step * 0.36));
  data.days.forEach((d, i) => disc(p.g, x0 + step * i + step / 2, p.y, rr, tone(q, v.get(d))));
  return rr;
};
/** The dates under a row of dots: one a week. */
const ticks = (p: Pages, data: Data, x0 = M, w = SPAN) => {
  const g = p.g, step = w / data.days.length, every = Math.max(7, Math.ceil(96 / step / 7) * 7);
  g.font = `500 18px ${FONT}`; g.fillStyle = SOFT; g.textAlign = "center";
  for (let i = 0; i < data.days.length; i += every) g.fillText(fmt(data.days[i]), Math.min(x0 + w - 34, Math.max(x0 + 34, x0 + step * i + step / 2)), p.y);
  g.textAlign = "left";
};
const legend = (p: Pages, items: [string, string][]) => {
  const g = p.g; let lx = M;
  for (const [c, l] of items) {
    disc(g, lx + 11, p.y - 8, 11, c);
    p.text(l, 22, 600, SOFT, lx + 30); g.font = `600 22px ${FONT}`; lx += 30 + g.measureText(l).width + 36;
  }
};
/** One legend for many questions: what the colours mean. */
const toneLegend = (p: Pages, qs: Tracker[]) => {
  const t = i18n.t.bind(i18n);
  legend(p, [[HARD, t("report.legend.hard")], [GOOD, t("report.legend.good")], ...(qs.some(neutralQ) ? [[NEUTRAL, t("report.legend.neutral")] as [string, string]] : []), [NONE, t("report.none")]]);
};
/** Every question gets a calendar in the full report (her note, Nov 12 2026: «почему не все календари выходят… так у
 *  нас вроде для этого и есть полный репорт»): her topics first, then what hurt or was missed most, then the rest. */
const calendarOrder = (data: Data): Tracker[] => {
  const h = hardTops(data), first = [...h.bad, ...h.missed].map((r) => r.q);
  return [...first, ...data.qs.filter((q) => !first.includes(q))];
};

const footers = (p: Pages, text: string) => {
  p.pages.forEach((c, i) => {
    const g = c.getContext("2d")!;
    g.font = `500 20px ${FONT}`; g.fillStyle = SOFT; g.textAlign = "left"; g.fillText(text, M, PX.h - M + 10);
    g.textAlign = "right"; g.fillText(`${i + 1} / ${p.pages.length}`, PX.w - M, PX.h - M + 10);
  });
};
const notesSection = (p: Pages, r: ReportInput, data: Data) => {
  if (!r.withNotes) return;
  const ns = r.notes.filter((x) => x.date >= data.first && x.date <= data.last && x.text.trim()).sort((a, b) => a.date.localeCompare(b.date));
  if (!ns.length) return;
  p.heading(i18n.t("report.notes"), 80);
  for (const nt of ns) {
    p.g.font = `500 24px ${FONT}`;
    const lines = wrap(p.g, nt.text.trim().replace(/\s+/g, " "), SPAN - 170);
    p.room(Math.min(lines.length, 8) * 34 + 24);
    p.text(fmt(nt.date), 23, 700, SOFT);
    lines.slice(0, 8).forEach((l, i) => { p.text(l, 24, 500, INK, M + 160); if (i < Math.min(lines.length, 8) - 1) p.y += 34; });
    p.y += 46;
  }
};

// --- what she did about it (Nov 15 2026) ----------------------------------------------------
/** Her rules (When to act), the changes she tried and how they went, steps done once, her own words from "Why?":
 *  only what touches the questions in the report and the period. */
const didSection = (p: Pages, r: ReportInput, data: Data) => {
  const t = i18n.t.bind(i18n);
  const ids = new Set(data.qs.map((q) => q.id));
  const rules = data.qs.filter((q) => q.threshold > 0 && (q.adviceAboveThreshold ?? "").trim()).map((q) => {
    const k = ruleKeyOf(q);
    const when = k === "week3" ? t("report.did.ruleWeek3") : k === "month10" ? t("report.did.ruleMonth10") : t("report.did.ruleCustom", { k: q.threshold, days: q.periodDays });
    return t("report.did.ruleLine", { q: capFirst(answerPhrase(t, q, q.problemWhen !== "no")), when, plan: localizeTrackerAdvice(q.adviceAboveThreshold.trim()) });
  });
  const endOf = (start: string) => { const d = date(start); d.setDate(d.getDate() + EXPERIMENT_DAYS - 1); return isoLocal(d); };
  const tries = getExperiments().filter((x) => x.start <= data.last && (x.reviewed ?? endOf(x.start)) >= data.first).map((x) => {
    if (!x.reviewed && !experimentOver(x)) return t("report.did.tryNow", { change: testNameOf(x.change), from: fmt(x.start), k: Math.min(experimentDay(x), EXPERIMENT_DAYS), n: EXPERIMENT_DAYS });
    const v = verdictOf(experimentResult(x, r.trackers, r.entries));
    return `${t("report.did.tryLine", { change: testNameOf(x.change), from: fmt(x.start), to: fmt(endOf(x.start)) })} — ${t(`experiment.verdict.${v}`)}`;
  });
  const done = doneActions().filter((a) => a.date >= data.first && a.date <= data.last && ids.has(a.trackerId))
    .map((a) => t("report.did.doneLine", { date: fmt(a.date), plan: a.kind === "home" ? t(a.plan) : testNameOf(a.plan) }));
  const words = reasonLines(t, r.trackers.filter((q) => ids.has(q.id)), r.entries, data.days);
  if (!rules.length && !tries.length && !done.length && !words.length) return;
  p.heading(t("report.did.title"), 120);
  let firstBlock = true;
  const block = (label: string, lines: string[]) => {
    if (!lines.length) return;
    p.room(110); p.y += firstBlock ? 14 : 58; firstBlock = false; p.label(label); p.y += 4;
    for (const line of lines) {
      const g = p.g; g.font = `600 23px ${FONT}`;
      const ls = wrap(g, line, SPAN - 34);
      p.room(ls.length * 33 + 14); p.y += 42;
      const pg = p.g; pg.fillStyle = INK; pg.beginPath(); pg.arc(M + 7, p.y - 8, 5, 0, Math.PI * 2); pg.fill();
      ls.forEach((l, i) => { if (i) p.y += 33; p.text(l, 23, 600, INK, M + 28); });
    }
  };
  block(t("report.did.rules"), rules);
  block(t("report.did.tries"), tries);
  block(t("report.did.done"), done);
  block(t("report.did.words"), words);
};

// --- the pages (Dec 26 2026) ----------------------------------------------------------
// Each answer is shown once (her pick, Dec 26 2026). Page 1 is the whole story: the main thing big, with its calendar;
// what came on the same days; every question as one row of dots. The full one adds a calendar of each other question,
// then the rest in words.
/** Weeks Monday to Sunday for the period, dates in the dots while there is room. Returns the height. */
const weeksGrid = (g: CanvasRenderingContext2D, data: Data, q: Tracker, x: number, y: number, w: number, maxH: number, icons?: Map<string, HTMLImageElement | null>): number => {
  const v = data.vals.get(q.id) ?? new Map<string, unknown>();
  const dow = (d: string) => (date(d).getDay() + 6) % 7, lead = dow(data.first), rows = Math.ceil((lead + data.days.length) / 7);
  const left = 52, cw = (w - left) / 7, rh = Math.min(cw, (maxH - 34) / rows), r = Math.min(cw, rh) * 0.4, small = Math.max(15, Math.min(21, cw * 0.27));
  g.textAlign = "center"; g.font = `700 ${small}px ${FONT}`; g.fillStyle = SOFT;
  for (let i = 0; i < 7; i++) g.fillText(formatDate(new Date(2024, 0, 1 + i), locale(), { weekday: "short" }).replace(".", "").slice(0, cw < 60 ? 2 : 3), x + left + cw * (i + 0.5), y + 16);
  data.days.forEach((d, i) => {
    const k = lead + i, cx = x + left + cw * ((k % 7) + 0.5), cy = y + 34 + rh * (Math.floor(k / 7) + 0.5), n = date(d).getDate(), fill = tone(q, v.get(d));
    disc(g, cx, cy, r, fill);
    g.textBaseline = "middle";
    if (r >= 14) { g.font = `700 ${Math.round(r * 0.8)}px ${FONT}`; g.fillStyle = fill === NONE ? SOFT : fill === GOOD ? GOOD_INK : toneInk(fill); g.fillText(String(n), cx, cy + 1); }
    const ic = icons?.get(d); if (ic) { const z = Math.max(26, r * 1.1); g.drawImage(ic, cx + r * 0.35, cy - r - z * 0.45, z, z * (ic.height / ic.width)); }
    // the month's name by the week it starts in
    if (i === 0 || n === 1) { const next = data.days.findIndex((z, m) => m > i && date(z).getDate() === 1); if (i || next < 0 || Math.floor((lead + next) / 7) > 0) { g.textAlign = "left"; g.font = `700 ${small}px ${FONT}`; g.fillStyle = SOFT; g.fillText(formatDate(date(d), locale(), { month: "short" }).replace(".", "").slice(0, 3), x, cy + 1); g.textAlign = "center"; } }
    g.textBaseline = "alphabetic";
  });
  g.textAlign = "left";
  return 34 + rows * rh;
};
/** k of n times, as n dots with k of them filled. */
const timesDots = (p: Pages, k: number, n: number, x: number, w: number) => {
  const step = Math.min(30, w / n), r = step * 0.38;
  for (let i = 0; i < n; i++) disc(p.g, x + step * (i + 0.5), p.y, r, i < k ? NEUTRAL : NEUTRAL_NO);
  return step * n;
};
const linkRows = (p: Pages, data: Data, max: number) => {
  const t = i18n.t.bind(i18n);
  if (!data.pairs.length) { p.y += 40; p.text(t("report.togetherNone"), 23, 600, SOFT); return; }
  for (const c of data.pairs.slice(0, max)) {
    const L = linkLine(c), l = linkOf(c);
    p.g.font = `700 25px ${FONT}`;
    const lines = wrap(p.g, L.head, SPAN);
    p.room(lines.length * 34 + 60); 
    lines.forEach((x) => { p.y += 34; p.text(x, 25, 700, INK); });
    p.y += 30; const { k, n } = linkNumbers(l), dw = timesDots(p, k, n, M, SPAN * 0.46);
    p.y += 8; p.text(L.count, 21, 600, SOFT, M + dw + 18); p.y += 20;
  }
};
const drawPages = async (r: ReportInput, data: Data): Promise<HTMLCanvasElement[]> => {
  const t = i18n.t.bind(i18n), p = new Pages(), g = p.g, me = r.audience === "me";
  // whose, when, how full
  const icons = new Map<string, HTMLImageElement | null>();
  if (me) {
    const ev = islandEvenings(r.trackers, r.entries), ids = [...new Set(data.qs.map((x) => islandOf(x)))].sort((a, b) => (ev.get(b) ?? 0) - (ev.get(a) ?? 0)).slice(0, 3);
    const spots = [{ x: 250, y: 70, s: 210 }, { x: 425, y: 30, s: 140 }, { x: 95, y: 24, s: 140 }];
    for (let i = ids.length - 1; i >= 0; i--) { const n = artOf(ids[i], ev.get(ids[i]) ?? 0), im = await load(art(n, false)); if (!im) continue; const w = spots[i].s, h = w * (ASPECT[n] ?? im.height / im.width); g.drawImage(im, PX.w - M - 490 + spots[i].x - w / 2, M + spots[i].y - h / 2, w, h); }
    const kept = keptTreasures(); for (const it of ITEMS) { const d = kept[it.id]; if (d && d >= data.first && d <= data.last && !icons.has(d)) icons.set(d, await load(mapPicFor(it.pic, false))); }
  }
  const ball = me ? null : await load(planetDay);
  if (ball) { const s = 150, x = PX.w - M - s, y = M - 20; g.save(); g.shadowColor = "rgba(150,120,230,.45)"; g.shadowBlur = 40; g.beginPath(); g.arc(x + s / 2, y + s / 2, s / 2, 0, Math.PI * 2); g.fillStyle = "#cfe3f7"; g.fill(); g.shadowBlur = 0; g.clip(); const k = ball.height * 0.62; g.drawImage(ball, ball.width * 0.02, ball.height * 0.16, k, k, x, y, s, s); const sh = g.createRadialGradient(x + s * 0.36, y + s * 0.3, s * 0.1, x + s / 2, y + s / 2, s * 0.56); sh.addColorStop(0, "rgba(255,255,255,.28)"); sh.addColorStop(0.55, "rgba(255,255,255,0)"); sh.addColorStop(1, "rgba(70,60,150,.34)"); g.fillStyle = sh; g.fillRect(x, y, s, s); g.restore(); }
  p.y += 34; p.text(t(`report.for.${r.audience}`), 48, 800, INK);
  if (r.name?.trim()) { p.y += 46; p.text(r.name.trim(), 28, 700, INK); }
  p.y += 44; p.text((({ from, to }) => `${from} – ${to}`)(span(data.first, data.last)), 26, 600, SOFT);
  p.y += 34; p.text(capFirst(t("report.daysAnswered", { k: data.answeredDays, count: data.days.length })), 23, 600, SOFT);
  // the main thing, big, with its calendar
  const tops = hardTops(data), top = [...tops.bad, ...tops.missed][0], q = top?.q ?? data.qs.find((x) => !neutralQ(x)) ?? data.qs[0], c = countsOf(data, q);
  const yes = top ? q.problemWhen === "yes" : true, k = top ? c.hard : c.yes, colX = M + SPAN * 0.42;
  p.y += 78; const y0 = p.y;
  g.font = `800 36px ${FONT}`;
  const name = templateIdOf(q) || q.words?.yes ? capFirst(answerPhrase(t, q, yes)) : title(q);
  wrap(g, name, colX - M - 30).slice(0, 3).forEach((l, i) => { if (i) p.y += 44; p.text(l, 36, 800, INK); });
  p.y += 150; p.text(String(k), 170, 800, top ? HARD : neutralQ(q) ? NEUTRAL : GOOD, M - 6);
  g.font = `800 170px ${FONT}`; const nw = g.measureText(String(k)).width;
  p.text(t("report.page.of", { count: c.ans.length }), 30, 700, INK, M + nw + 6);
  const facts: string[] = [];
  if (top) {
    let run = 0, best = 0; for (const d of c.ans) { if (isHardAnswer(q, c.v.get(d))) run = 0; else best = Math.max(best, ++run); }
    const half = Math.floor(c.ans.length / 2), in1 = c.ans.slice(0, half).filter((d) => isHardAnswer(q, c.v.get(d))).length;
    if (c.ans.length >= 10) facts.push(t("report.page.halves", { h1: in1, h2: c.hard - in1 }));
    if (best >= 3) facts.push(t("report.page.calm", { count: best }));
  }
  p.y += 22; facts.forEach((f) => { p.y += 38; p.text(f, 24, 600, INK); });
  const gh = weeksGrid(g, data, q, colX, y0 - 28, PX.w - M - colX, 400, icons);
  p.y = Math.max(p.y, y0 - 28 + gh);
  // what came on the same days (one question has nothing to compare with, and its days are already above)
  const order = calendarOrder(data);
  if (order.length > 1) {
  p.y += 74; p.text(t("report.page.same"), 32, 800, INK); p.y += 14;
  linkRows(p, data, 3); if (data.pairs.length) { p.y += 22; p.text(t("link.honest"), 20, 500, SOFT); }
  // every question once: its days as dots
  p.y += 74; p.text(t("report.page.all"), 32, 800, INK);
  p.y += 40; toneLegend(p, data.qs);
  const long = data.days.length > 40, sx = long ? M : M + SPAN * 0.36, sw = long ? SPAN : SPAN * 0.5;
  p.y += 34; ticks(p, data, sx, sw); if (long) p.y += 8; if (!long) p.text(t("report.yes"), 18, 700, SOFT, PX.w - M, "right"); p.y -= 4;
  const rowH = long ? 62 : 42, fitN = Math.floor((PX.h - M - 50 - p.y) / rowH), shown = order.length > fitN ? order.slice(0, fitN - (long && r.kind === "full" ? 0 : 1)) : order;
  for (const x of shown) {
    const cc = countsOf(data, x), kn = t("report.page.kn", { k: cc.yes, n: cc.ans.length });
    p.y += long ? 34 : rowH; g.font = `700 22px ${FONT}`; p.text(fit(g, title(x), long ? SPAN * 0.7 : sx - M - 24), 22, 700, INK);
    p.text(long ? `${t("report.yes")}: ${kn}` : kn, 22, 700, INK, PX.w - M, "right");
    if (long) { p.y += 22; strip(p, data, x, sx, sw, 10); p.y += 6; } else { p.y -= 7; strip(p, data, x, sx, sw, 10); p.y += 7; }
  }
  // the short one says how many are left out; the full one has them all on the next page
  if (order.length > shown.length && r.kind === "short") { p.y += long ? 36 : rowH; p.text(t("report.more", { count: order.length - shown.length }), 21, 600, SOFT); }
  }
  if (r.kind === "full") {
    // a calendar of each other question, three across, only the weeks of the period (the main one has its own on page 1)
    const rest = order.filter((x) => x !== q);
    if (rest.length) { p.add(); p.y += 20; p.text(t("report.calendars"), 34, 800, INK); p.y += 44; toneLegend(p, data.qs); p.y += 10; }
    const gap = 44, w = (SPAN - gap * 2) / 3, h = data.days.length > 40 ? 460 : 312;
    for (let i = 0; i < rest.length; i += 3) {
      p.room(h + 60); p.y += 46;
      rest.slice(i, i + 3).forEach((x, j) => { const X = M + j * (w + gap); p.g.font = `700 22px ${FONT}`; const cc = countsOf(data, x), kn = t("report.page.kn", { k: cc.yes, n: cc.ans.length }); p.text(fit(p.g, title(x), w), 22, 700, INK, X); p.y += 28; p.text(`${t("report.yes")}: ${kn}`, 19, 600, SOFT, X); p.y -= 28; weeksGrid(p.g, data, x, X, p.y + 48, w, h - 62); });
      p.y += h;
    }
    if (data.pairs.length > 3) { p.heading(t("report.page.sameAll"), 120); p.y -= 30; linkRows(p, { ...data, pairs: data.pairs.slice(3) }, 99); }
    didSection(p, r, data);
    notesSection(p, r, data);
  }
  footers(p, t(me ? "report.me.footer" : "report.pro.footer"));
  return p.pages;
};

/** The pages as JPEG data URLs (A4, 150 dpi). */
export const drawReport = async (r: ReportInput): Promise<string[]> => {
  try { await document.fonts?.load(`700 40px 'MeMap Sans'`); await document.fonts?.load(`800 40px 'MeMap Sans'`); } catch { /* system font */ }
  setReportColors(!!r.print);
  const data = collect(r);
  const pages = await drawPages(r, data);
  return pages.map((c) => c.toDataURL("image/jpeg", 0.9));
};
