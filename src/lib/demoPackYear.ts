// "A whole year" demo pack (her ask, Dec 19 2026: an ad like the paper year-in-pixels trackers people colour in with a
// marker, which get many views — popular questions, every day of a year filled in). The questions are the "confession"
// pages that got 100k–1M views on such accounts (crying, days at home, wanting to quit the job, bare-minimum days) plus
// headaches, the cycle, snooze, sweets, sleep and happy days. Every question has an answer on every day of the year before today; today stays empty, to be filled in on camera.
// The year has seasons (darker months: more snooze, more days at home, more crying), a 28-day cycle, workdays and
// weekends, so the calendars look lived and the links are real ones: headaches on period days and after short nights,
// tears mostly on days at home or with no wish to work, happy days outside.
import type { NovPack } from "@/lib/demoPacksNov";

export const YEAR_DAYS = 365;

/** A small seeded random (mulberry32): the same year every time. */
const rng = (seed: number) => () => {
  seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const clamp = (p: number) => Math.max(0.01, Math.min(0.97, p));

export interface YearPack {
  id: "year";
  templateIds: string[];
  own: NonNullable<NovPack["own"]>;
  script: (days: number) => Map<string, (boolean | undefined)[]>;
}

export const yearPack: YearPack = {
  id: "year",
  templateIds: ["cried-today", "outside-30min", "didnt-want-to-work", "headache", "period-day", "slept-enough", "no-snooze", "ate-sweets", "felt-happy"],
  own: [{ key: "minimum", en: "Was it a bare-minimum day?", ru: "Был день на минималках?", problemWhen: "yes" }],
  script: (n) => {
    const r = rng(2026);
    const yes = (p: number) => r() < clamp(p);
    const today = new Date();
    const out: Record<string, (boolean | undefined)[]> = {};
    for (const k of ["cried-today", "outside-30min", "didnt-want-to-work", "headache", "period-day", "slept-enough", "no-snooze", "ate-sweets", "felt-happy", "own:minimum"]) out[k] = [];
    let prevShort = false;
    for (let i = 0; i < n; i++) {
      const d = new Date(today); d.setDate(d.getDate() - (n - 1 - i));
      const month = d.getMonth(), wd = d.getDay();
      const weekend = wd === 0 || wd === 6;
      // 1 in deep winter (Dec–Feb), 0 in summer
      const dark = (Math.cos(((month + 0.5) / 12) * 2 * Math.PI) + 1) / 2;
      // a 28-day cycle, 5 days of period (a day or two of drift now and then)
      const cycleDay = (i + 9 + Math.floor(i / 120)) % 28;
      const period = cycleDay < 5;
      const outside = yes(weekend ? 0.8 - 0.35 * dark : 0.62 - 0.4 * dark);
      const short = yes(0.18 + 0.12 * dark + (weekend ? -0.08 : 0.05));
      const noWork = !weekend && yes(0.22 + 0.2 * dark + (wd === 1 ? 0.2 : 0) + (short ? 0.12 : 0));
      const headache = yes(0.07 + (period && cycleDay < 3 ? 0.55 : 0) + (short ? 0.22 : 0) + (prevShort ? 0.06 : 0));
      const cried = yes(0.05 + (noWork ? 0.2 : 0) + (!outside ? 0.12 : 0) + (period ? 0.1 : 0) + 0.06 * dark);
      const minimum = yes(0.06 + (cried ? 0.35 : 0) + (headache ? 0.25 : 0) + (!outside && weekend ? 0.15 : 0));
      const snooze = yes(0.3 + 0.35 * dark + (short ? 0.25 : 0));
      const sweets = yes(0.1 + (period ? 0.35 : 0) + (cried ? 0.2 : 0) + (noWork ? 0.08 : 0));
      const happy = yes(0.3 + (outside ? 0.32 : 0) + (weekend ? 0.08 : 0) - (cried ? 0.3 : 0) - (headache ? 0.12 : 0) - 0.08 * dark);
      out["cried-today"].push(cried);
      out["outside-30min"].push(outside);
      out["didnt-want-to-work"].push(noWork);
      out["headache"].push(headache);
      out["period-day"].push(period);
      out["slept-enough"].push(!short);
      out["no-snooze"].push(!snooze);
      out["ate-sweets"].push(sweets);
      out["felt-happy"].push(happy);
      out["own:minimum"].push(minimum);
      prevShort = short;
    }
    // today is left empty: she fills it in herself on camera (Dec 19 2026)
    for (const k of Object.keys(out)) out[k][n - 1] = undefined;
    return new Map(Object.entries(out));
  },
};
