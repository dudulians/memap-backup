// How long she has been with MeMap, from her first answer (her note, Dec 2 2026: the upgrade tiles said "5 days" for
// someone with the app for three months who answered on 5 of those days — it read as "you've been with us 5 days").
// The days with answers stay where they're named as such ("5 days with answers").
import { Tracker, TrackerEntry } from "@/types/tracker";
import { isoLocal } from "@/lib/doors";

export type WithMemap = { n: number; key: "upgrade.withDays" | "upgrade.withMonths" | "upgrade.withYears" };

const parse = (iso: string) => { const [y, m, d] = iso.slice(0, 10).split("-").map(Number); return new Date(y, m - 1, d); };

/** Whole calendar years, else months, else days (today counts as day 1), since the first answer. */
export const withMemap = (trackers: Tracker[], entries: TrackerEntry[], now = new Date()): WithMemap => {
  const today = isoLocal(now);
  let first: string | null = null;
  for (const e of entries) if (e.date <= today && (first === null || e.date < first)) first = e.date;
  // no answers yet: from the first question she added
  if (first === null) for (const t of trackers) if (t.createdAt) { const d = isoLocal(new Date(t.createdAt)); if (d <= today && (first === null || d < first)) first = d; }
  if (first === null) return { n: 1, key: "upgrade.withDays" };
  const a = parse(first), b = parse(today);
  const months = (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth()) - (b.getDate() < a.getDate() ? 1 : 0);
  if (months >= 12) return { n: Math.floor(months / 12), key: "upgrade.withYears" };
  if (months >= 1) return { n: months, key: "upgrade.withMonths" };
  return { n: Math.round((b.getTime() - a.getTime()) / 86_400_000) + 1, key: "upgrade.withDays" };
};
