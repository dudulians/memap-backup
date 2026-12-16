// Days before the start (her note on the 2.0.3 TestFlight build, Dec 16 2026: some people kept a history on paper,
// so new people can fill in days BEFORE the day they began with MeMap).
//
// An earlier day is an ordinary answer (memap_entries, merged through iCloud per question per day), so the links,
// My days, the charts, When to act, the report of your days and the islands see it like any other day. The path does
// not: its weeks and week reports count from the start (memap_path_start), which never moves back past its own
// week's Monday (extendPathStart), so no new weeks or reports appear and week numbers stay. The flame doesn't either:
// a day before the start that was added later (from paper or memory) never makes a run of evenings longer. Which days
// those are is kept here, a set of dates that travels through iCloud with her answers; a day someone answered in the
// app on time (an old user's days before the new look) is never in it.
//
// How far back: a year before the start (EARLIER_DAYS_BACK), enough for any paper diary, and the month arrows stop.

const KEY = "memap_earlier_days";
const START_KEY = "memap_path_start";
export const EARLIER_DAYS_BACK = 365;

const read = (): Set<string> => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || "[]");
    return new Set(Array.isArray(v) ? v.filter((d): d is string => typeof d === "string") : []);
  } catch {
    return new Set();
  }
};

const startOf = (): string | null => {
  try { return localStorage.getItem(START_KEY); } catch { return null; }
};

/** The first day that can be filled in: a year before the start. */
export const earliestDay = (start: string): string => {
  const d = new Date(Number(start.slice(0, 4)), Number(start.slice(5, 7)) - 1, Number(start.slice(8, 10)) - EARLIER_DAYS_BACK);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** The first answer saved for a day before the start (the day had none yet): it is an earlier day, added later. An
 *  answer changed on a day that already had answers is never one (an old user correcting a day of the old look). */
export const noteEarlierDay = (date: string, hadAnswers: boolean) => {
  const start = startOf();
  if (!start || date >= start || hadAnswers) return;
  const all = read();
  if (all.has(date)) return;
  all.add(date);
  try { localStorage.setItem(KEY, JSON.stringify([...all].sort())); } catch { /* it only lights the flame longer */ }
};

/** The dates a run of evenings may count: earlier days added later stay out while they are before the start. */
export const streakDates = (dates: string[]): string[] => {
  const start = startOf();
  if (!start) return dates;
  const early = read();
  if (early.size === 0) return dates;
  return dates.filter((d) => !(d < start && early.has(d)));
};

/** The same for answers (per-question and whole-day streaks). */
export const streakEntries = <T extends { date: string }>(entries: T[]): T[] => {
  const start = startOf();
  if (!start) return entries;
  const early = read();
  if (early.size === 0) return entries;
  return entries.filter((e) => !(e.date < start && early.has(e.date)));
};
