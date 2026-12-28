// Earlier days (her note on the 2.0.3 TestFlight build, Dec 16 2026: some new people kept a history on paper, and the
// days before their start were faint and could not be tapped). A page of its own, like My days (FullPage, Dec 16
// 2026): one month at a time, Monday to Sunday with its weekdays, a gold day = a day with answers, the start marked
// with a flag. A tap on a day opens that day's questions all at once (DaySheet), and "Next day" goes on through the
// notebook. It goes back a year before the start (src/lib/earlierDays.ts EARLIER_DAYS_BACK).
//
// How they count, in short: links, My days, the charts, When to act and the islands use them; the path's weeks, its
// reports and the flame count from the start (src/lib/earlierDays.ts).
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { addDays, addMonths, endOfMonth, endOfWeek, format, isSameMonth, startOfMonth, startOfWeek, subMonths } from "date-fns";
import { ru as ruLocale } from "date-fns/locale";
import { ChevronLeft, ChevronRight, Flag } from "lucide-react";
import { FullPage } from "@/components/ui/full-page";
import { getLanguage } from "@/lib/i18n";
import { haptics } from "@/lib/haptics";
import { cn } from "@/lib/utils";
import { earliestDay } from "@/lib/earlierDays";
import { isAutoEntry } from "@/lib/periodMark";
import type { Tracker, TrackerEntry } from "@/types/tracker";

const MONDAY = new Date(2024, 0, 1);
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const dayOf = (s: string) => new Date(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10)));

export const EarlierDays = ({ open, onClose, start, trackers, entries, onPick }: {
  open: boolean;
  onClose: () => void;
  /** the path's start (memap_path_start) */
  start: string;
  trackers: Tracker[];
  entries: TrackerEntry[];
  /** a day tapped: its questions open over the page */
  onPick: (date: string) => void;
}) => {
  const { t } = useTranslation();
  const dateLocale = getLanguage() === "ru" ? ruLocale : undefined;
  const today = iso(new Date());
  const first = earliestDay(start);
  // the month with the last day before the start: where a paper diary ends
  const [month, setMonth] = useState(() => startOfMonth(addDays(dayOf(start), -1)));
  useEffect(() => { if (open) setMonth(startOfMonth(addDays(dayOf(start), -1))); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  // days with any answer to one of her questions
  const answered = useMemo(() => {
    const ids = new Set(trackers.filter((tr) => !tr.archived && tr.source !== "play").map((tr) => tr.id));
    return new Set(entries.filter((e) => ids.has(e.trackerId) && !isAutoEntry(e)).map((e) => e.date));
  }, [trackers, entries]);
  const before = useMemo(() => [...answered].filter((d) => d < start).length, [answered, start]);

  const cells = useMemo(() => {
    const out: { date: string; n: number; inMonth: boolean }[] = [];
    for (let d = startOfWeek(startOfMonth(month), { weekStartsOn: 1 }); d <= endOfWeek(endOfMonth(month), { weekStartsOn: 1 }); d = addDays(d, 1)) {
      out.push({ date: iso(d), n: d.getDate(), inMonth: isSameMonth(d, month) });
    }
    return out;
  }, [month]);
  const canBack = startOfMonth(month) > startOfMonth(dayOf(first));
  const canOn = startOfMonth(month) < startOfMonth(new Date());
  const title = (() => { const s = format(month, "LLLL yyyy", { locale: dateLocale }); return s.charAt(0).toUpperCase() + s.slice(1); })();
  const startName = (() => { const s = format(dayOf(start), "EEE d MMM", { locale: dateLocale }).replace(".", ""); return s.charAt(0).toUpperCase() + s.slice(1); })();

  return (
    <FullPage open={open} onOpenChange={(o) => { if (!o) onClose(); }} backLabel={t("common.today")} ariaTitle={t("earlier.title")}>
      <div data-earlier-page className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 pb-10">
        <h2 className="pb-1 text-ms-title font-bold tracking-tight">{t("earlier.title")}</h2>
        <p className="text-ms-main font-semibold leading-snug text-muted-foreground">{t("earlier.line")}</p>

        {/* the one number: days with answers before the start */}
        {before > 0 && (
          <p data-earlier-count className="mt-4 flex items-baseline gap-2.5">
            <span className="text-ms-title font-bold leading-none tracking-tight tabular-nums">{before}</span>
            <span className="text-ms-main font-semibold">{t("earlier.daysN", { count: before })}</span>
          </p>
        )}

        <div className="mt-4 flex items-center">
          <button type="button" data-earlier-prev disabled={!canBack} onClick={() => { if (canBack) { haptics.tap(); setMonth((m) => subMonths(m, 1)); } }}
            aria-label={t("overview.prevMonth")} className="-ml-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted-foreground disabled:opacity-30">
            <ChevronLeft className="h-5 w-5" />
          </button>
          <p data-earlier-month className="min-w-0 flex-1 truncate text-center text-ms-main font-semibold text-muted-foreground">{title}</p>
          <button type="button" data-earlier-next disabled={!canOn} onClick={() => { if (canOn) { haptics.tap(); setMonth((m) => addMonths(m, 1)); } }}
            aria-label={t("overview.nextMonth")} className="-mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted-foreground disabled:opacity-30">
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-2 grid grid-cols-7">
          {Array.from({ length: 7 }, (_, i) => (
            <span key={i} className="text-center text-ms-small font-semibold uppercase text-muted-foreground">
              {format(addDays(MONDAY, i), dateLocale ? "EEEEEE" : "EEEEE", { locale: dateLocale })}
            </span>
          ))}
        </div>
        <div className="mt-1.5 grid grid-cols-7 gap-y-2">
          {cells.map((c) => {
            if (!c.inMonth) return <span key={c.date} className="h-11 w-11" />;
            const out = c.date > today || c.date < first;
            const done = answered.has(c.date);
            const isStart = c.date === start;
            return (
              <div key={c.date} className="flex items-center justify-center">
                <button type="button" data-earlier-day={c.date} disabled={out} onClick={() => { haptics.tap(); onPick(c.date); }}
                  aria-label={`${format(dayOf(c.date), "EEEE d MMMM", { locale: dateLocale })}${isStart ? ` · ${t("earlier.yourStart")}` : ""}`}
                  className={cn("relative grid h-11 w-11 place-items-center rounded-full text-ms-small font-extrabold tabular-nums transition-transform active:scale-95",
                    out ? "text-muted-foreground/40"
                      : done ? "bg-[linear-gradient(180deg,#FFD866_0%,#F6B92B_100%)] text-white"
                      : c.date === today ? "bg-[hsl(var(--coin-teal))] text-white"
                      : "bg-foreground/[0.05] text-foreground/70 dark:bg-white/10")}>
                  {c.n}
                  {isStart && (
                    <span data-earlier-start aria-hidden="true" className="absolute -right-1 -top-1 grid h-[18px] w-[18px] place-items-center rounded-full bg-[hsl(var(--coin-teal))] text-white shadow-sm">
                      <Flag className="h-[10px] w-[10px]" strokeWidth={3} />
                    </span>
                  )}
                </button>
              </div>
            );
          })}
        </div>

        {/* what the flag is, once, under the month */}
        <p className="mt-4 flex items-center justify-center gap-2 text-ms-main font-medium text-muted-foreground">
          <span aria-hidden="true" className="grid h-[18px] w-[18px] place-items-center rounded-full bg-[hsl(var(--coin-teal))] text-white"><Flag className="h-[10px] w-[10px]" strokeWidth={3} /></span>
          {t("earlier.yourStart")} · {startName}
        </p>
      </div>
    </FullPage>
  );
};
