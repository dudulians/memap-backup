// "Your 2026": a year of one question, counted from her own answers (Dec 25 2026; the look was tried first as a live
// page, marketing/ideas/wrapped-2026). Nothing here is guessed: a card whose fact isn't there for these days is left out
// (no month that stands out, no weekday, no link), and a day without an answer is never counted as a "no".
import type { Tracker, TrackerEntry } from "@/types/tracker";
import type { Note } from "@/lib/notes";
import { noteQuestionIds } from "@/lib/notes";
import { computeCorrelations, linksWithin, trackerPolarity } from "@/lib/correlations";
import { LINKS_TOP, isTestQuestion, linkOf, linkWorthShowing, openLinks, rankLinks } from "@/lib/islands";
import { matchTemplateIdByTitle } from "@/lib/relatedQuestions";
import { HOME_HARM_IDS } from "@/lib/supportLines";

/** Answered days a question needs for a recap. */
export const WRAP_AT = 14;

export type WrapLink = ReturnType<typeof linkOf>;
export interface WrapDay { date: string; m: number; d: number; /** 0 = Monday */ w: number; yes: boolean }
export interface Wrap {
  year: number;
  q: Tracker;
  polarity: "good" | "bad" | "neutral";
  /** answered days, oldest first */
  days: WrapDay[];
  total: number;
  /** the month with the most such days, when one clearly stands out */
  month: { m: number; n: number } | null;
  /** the longest run of good days in a row (no headache; a workout), every day of it answered */
  streak: { from: number; n: number; yes: boolean } | null;
  weekday: { w: number; n: number } | null;
  link: WrapLink | null;
  /** her words from one of those days */
  note: { date: string; text: string } | null;
}

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const nextIso = (s: string) => { const d = new Date(`${s}T12:00:00`); d.setDate(d.getDate() + 1); return iso(d); };

/** The year to look back at: this one, and in January still the last one when it has enough days. */
export const wrapYear = (entries: TrackerEntry[], now = new Date()): number => {
  const y = now.getFullYear();
  if (now.getMonth() > 0) return y;
  return new Set(entries.filter((e) => e.date.startsWith(`${y - 1}-`)).map((e) => e.date)).size >= WRAP_AT ? y - 1 : y;
};

const daysOf = (q: Tracker, entries: TrackerEntry[], year: number): WrapDay[] => {
  const by = new Map<string, boolean>();
  for (const e of entries) if (e.trackerId === q.id && typeof e.value === "boolean" && e.date.startsWith(`${year}-`)) by.set(e.date, e.value);
  return [...by].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([date, yes]) => {
    const [, m, d] = date.split("-").map(Number);
    return { date, m: m - 1, d, w: (new Date(`${date}T12:00:00`).getDay() + 6) % 7, yes };
  });
};

/** Her questions with a year to show, the fullest first. A partner shouting or saying hurtful things is never a
 *  festive picture. */
export const wrapQuestions = (trackers: Tracker[], entries: TrackerEntry[], year: number): { q: Tracker; total: number; answered: number }[] =>
  trackers
    .filter((q) => !q.archived && q.source !== "play" && !isTestQuestion(q) && !HOME_HARM_IDS.has(matchTemplateIdByTitle(q.title) ?? ""))
    .map((q) => { const ds = daysOf(q, entries, year); return { q, answered: ds.length, total: ds.filter((x) => x.yes).length }; })
    // "0 days" is worth a picture only when the thing is a hard one
    .filter((x) => x.answered >= WRAP_AT && (x.total > 0 || trackerPolarity(x.q) === "bad"))
    .sort((a, b) => b.answered - a.answered);

export const buildWrap = (q: Tracker, trackers: Tracker[], entries: TrackerEntry[], notes: Note[], year: number): Wrap => {
  const days = daysOf(q, entries, year), polarity = trackerPolarity(q);
  const hits = days.filter((x) => x.yes), total = hits.length;

  // a month stands out when it has the most such days AND the biggest share of its answers (a month with more answers
  // would win by that alone), among at least three months with enough of them
  let month: Wrap["month"] = null;
  const ms = Array.from({ length: 12 }, (_, m) => ({ m, n: hits.filter((x) => x.m === m).length, all: days.filter((x) => x.m === m).length })).filter((x) => x.all >= 10);
  if (ms.length >= 3) {
    const [a, b] = [...ms].sort((x, y) => y.n - x.n);
    if (a.n >= 3 && a.n > b.n && a.n === Math.max(...Array.from({ length: 12 }, (_, m) => hits.filter((x) => x.m === m).length)) && ms.every((x) => x === a || x.n / x.all < a.n / a.all)) month = { m: a.m, n: a.n };
  }

  let streak: Wrap["streak"] = null;
  if (polarity !== "neutral") {
    const want = polarity === "good";
    let from = -1;
    for (let i = 0; i < days.length; i++) {
      if (days[i].yes !== want) { from = -1; continue; }
      if (from < 0 || nextIso(days[i - 1].date) !== days[i].date) from = i;
      const n = i - from + 1;
      if (n >= 3 && n > (streak?.n ?? 0)) streak = { from, n, yes: want };
    }
    // a run as long as all the days says the total again
    if (streak && streak.n === days.length) streak = null;
  }

  // a weekday: eight weeks of answers, clearly the most, and well over the usual share
  let weekday: Wrap["weekday"] = null;
  if (days.length >= 56 && total >= 8) {
    const ws = Array.from({ length: 7 }, (_, w) => ({ w, n: hits.filter((x) => x.w === w).length, all: Math.max(1, days.filter((x) => x.w === w).length) })).sort((x, y) => y.n - x.n);
    if (ws[0].n >= 5 && ws[0].n > ws[1].n && ws[0].n / ws[0].all >= 1.4 * (total / days.length)) weekday = { w: ws[0].w, n: ws[0].n };
  }

  // a link the app already shows about this question, in this year's numbers; the one where it is the result first
  const live = trackers.filter((x) => !x.archived && x.source !== "play");
  const mine = rankLinks(openLinks(linksWithin(computeCorrelations(live, entries, LINKS_TOP), entries.filter((e) => e.date.startsWith(`${year}-`))).filter(linkWorthShowing), false))
    .map(linkOf).filter((l) => l.first.id === q.id || l.second.id === q.id);
  const link = mine.find((l) => l.second.id === q.id) ?? mine[0] ?? null;

  // a note about this question from one of the counted days; the month that stands out first, then the latest
  const on = new Set(hits.map((x) => x.date));
  const said = notes.filter((n) => !n.reasonFor && on.has(n.date) && noteQuestionIds(n).includes(q.id) && n.text.trim().length > 2 && n.text.trim().length <= 110)
    .sort((a, b) => (month ? Number(+b.date.slice(5, 7) - 1 === month.m) - Number(+a.date.slice(5, 7) - 1 === month.m) : 0) || (a.date < b.date ? 1 : -1));
  return { year, q, polarity, days, total, month, streak, weekday, link, note: said[0] ? { date: said[0].date, text: said[0].text.trim() } : null };
};

/** Such days per month (the Year calendar's numbers). */
export const yesCount = (entries: Iterable<{ value: unknown }>): number => { let n = 0; for (const e of entries) if (e.value === true) n++; return n; };
