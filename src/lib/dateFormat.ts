// Dates in words, with one formatter per language and look, made once (Dec 16 2026). A date written with
// date.toLocaleDateString(locale, options) builds a new formatter every time, about 50 times slower than reusing one;
// Today's path wrote ~300 dates while it first drew, a good part of the lag at the start (startup profile).
const made = new Map<string, Intl.DateTimeFormat>();
const DATE_PARTS = ["weekday", "year", "month", "day", "dateStyle"] as const;

/** The same words as date.toLocaleDateString(locale, options). */
export const formatDate = (date: Date, locale?: string | string[], options: Intl.DateTimeFormatOptions = {}): string => {
  // toLocaleDateString says "Invalid Date" where a formatter throws
  if (Number.isNaN(date.getTime())) return "Invalid Date";
  const key = `${Array.isArray(locale) ? locale.join(",") : locale ?? ""}|${JSON.stringify(options)}`;
  let f = made.get(key);
  if (!f) {
    // toLocaleDateString's own default: with no part of the date named, the date in numbers
    const opts: Intl.DateTimeFormatOptions = DATE_PARTS.some((k) => options[k] !== undefined) ? options : { ...options, year: "numeric", month: "numeric", day: "numeric" };
    f = new Intl.DateTimeFormat(locale, opts);
    made.set(key, f);
  }
  return f.format(date);
};
