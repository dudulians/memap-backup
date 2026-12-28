// The period calendar (her note, Dec 28 2026: a "Period started" button lit on Today all month was strange; take ideas
// from period journals, keep a small calendar here too). What journals and Apple's Cycle Tracking share: a month where a
// day is marked with one tap, the expected days shown apart, and the whole year on one page (mashaplans.com,
// littlecoffeefox.com, support.apple.com/120356). It opens from the avatar's sheet and from Settings, and Today asks
// "Did your period start?" only around the expected days (PeriodMark.tsx). Nothing here goes to statistics.
import { type ReactNode, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { addDays, addMonths, endOfMonth, endOfWeek, format, isSameMonth, startOfMonth, startOfWeek, subMonths } from "date-fns";
import { ru as ruLocale } from "date-fns/locale";
import { ChevronLeft, ChevronRight, Droplet } from "lucide-react";
import { FullPage } from "@/components/ui/full-page";
import { getLanguage } from "@/lib/i18n";
import { haptics } from "@/lib/haptics";
import { cn } from "@/lib/utils";
import { templateIdOf } from "@/lib/answerPhrases";
import { cycleInfo, notYet, periodPrompt, periodQuestion, periodState, togglePeriodDay, type PeriodChange } from "@/lib/periodMark";
import { getEntries, getTrackers } from "@/lib/storage";
import type { Tracker, TrackerEntry } from "@/types/tracker";

export const PERIOD_ROSE = "hsl(340 62% 60%)";
const PALE = "hsl(340 62% 60% / 0.2)";
const MONDAY = new Date(2024, 0, 1);
/** how many months back a day can be marked: a year of a paper journal */
const MONTHS_BACK = 12;
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const dayOf = (s: string) => new Date(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10)));
const locale = () => (getLanguage() === "ru" ? ruLocale : undefined);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const dayMonth = (d: string) => format(dayOf(d), locale() ? "d MMMM" : "MMMM d", { locale: locale() });

/** "December 14–18", "30 ноября – 4 декабря" */
const span = (a: string, b: string) => {
  if (a === b) return dayMonth(a);
  if (a.slice(0, 7) !== b.slice(0, 7)) return `${dayMonth(a)} – ${dayMonth(b)}`;
  return locale() ? `${Number(a.slice(8))}–${dayMonth(b)}` : `${dayMonth(a)}–${Number(b.slice(8))}`;
};

/** One month, Monday to Sunday. `on`: marked days, `soon`: expected ones, `hurt`: a dot under the date. */
export const PeriodMonth = ({ month, setMonth, on, soon, hurt, onDay, back = MONTHS_BACK, ahead = 0 }: {
  month: Date; setMonth: (m: Date) => void; on: Set<string>; soon?: Set<string>; hurt?: Set<string>;
  onDay: (d: string) => void; back?: number; ahead?: number;
}) => {
  const { t } = useTranslation();
  const now = new Date(), today = iso(now);
  const cells: { date: string; n: number; inMonth: boolean }[] = [];
  for (let d = startOfWeek(startOfMonth(month), { weekStartsOn: 1 }); d <= endOfWeek(endOfMonth(month), { weekStartsOn: 1 }); d = addDays(d, 1)) cells.push({ date: iso(d), n: d.getDate(), inMonth: isSameMonth(d, month) });
  const canBack = startOfMonth(month) > startOfMonth(subMonths(now, back)), canOn = startOfMonth(month) < startOfMonth(addMonths(now, ahead));
  // the months beside this one by name: "‹ Nov" says where the arrow goes
  const arrow = "flex h-11 w-[72px] shrink-0 items-center text-ms-small font-bold disabled:text-muted-foreground disabled:opacity-30";
  const short = (d: Date) => cap(format(d, "LLL", { locale: locale() }).replace(".", ""));
  return (
    <div data-period-month={format(month, "yyyy-MM")}>
      <div className="flex items-center">
        <button type="button" data-period-prev data-onb-interactive disabled={!canBack} onClick={() => { haptics.tap(); setMonth(subMonths(month, 1)); }} aria-label={t("overview.prevMonth")} className={cn(arrow, "-ml-1 justify-start text-[hsl(var(--coin-teal))]")}><ChevronLeft className="h-5 w-5 shrink-0" strokeWidth={2.6} />{canBack && short(subMonths(month, 1))}</button>
        <p className="min-w-0 flex-1 whitespace-nowrap text-center text-ms-main font-bold max-[359px]:text-ms-small">{cap(format(month, "LLLL yyyy", { locale: locale() }))}</p>
        <button type="button" data-period-next data-onb-interactive disabled={!canOn} onClick={() => { haptics.tap(); setMonth(addMonths(month, 1)); }} aria-label={t("overview.nextMonth")} className={cn(arrow, "-mr-1 justify-end text-[hsl(var(--coin-teal))]")}>{canOn && short(addMonths(month, 1))}<ChevronRight className="h-5 w-5 shrink-0" strokeWidth={2.6} /></button>
      </div>
      <div className="mt-1 grid grid-cols-7">
        {Array.from({ length: 7 }, (_, i) => <span key={i} className="text-center text-ms-small font-semibold text-muted-foreground">{cap(format(addDays(MONDAY, i), locale() ? "EEEEEE" : "EEE", { locale: locale() }))}</span>)}
      </div>
      <div className="mt-1.5 grid grid-cols-7 gap-y-1.5">
        {cells.map((c) => {
          if (!c.inMonth) return <span key={c.date} className="h-10" />;
          const marked = on.has(c.date), exp = !marked && !!soon?.has(c.date), isToday = c.date === today;
          return (
            <span key={c.date} className="flex justify-center">
              <button type="button" data-period-cell={c.date} data-is={marked ? "on" : exp ? "soon" : "off"} data-onb-interactive disabled={c.date > today} aria-pressed={marked}
                aria-label={`${dayMonth(c.date)}${marked ? ` · ${t("period.word")}` : exp ? ` · ${t("period.legendSoon")}` : ""}`}
                onClick={() => { haptics.tap(); onDay(c.date); }}
                style={marked ? { background: PERIOD_ROSE } : exp ? { background: PALE } : undefined}
                className={cn("relative grid h-10 w-10 place-items-center rounded-full text-ms-small font-extrabold tabular-nums transition-transform active:scale-95",
                  marked ? "text-white" : isToday ? "bg-[hsl(var(--coin-teal))] text-white" : c.date > today ? (exp ? "text-foreground/80" : "text-muted-foreground/50") : "bg-foreground/[0.05] text-foreground/80 dark:bg-white/10")}>
                {c.n}
                {marked && hurt?.has(c.date) && <span data-period-hurt aria-hidden="true" className="absolute bottom-1 h-1.5 w-1.5 rounded-full bg-white" />}
              </button>
            </span>
          );
        })}
      </div>
    </div>
  );
};

/** Its own place in the World, under the four parts, for whoever tracks the period (her ask, Dec 28 2026): the name, and
 *  where things stand. */
export const PeriodCard = ({ trackers, entries, onOpen }: { trackers: Tracker[]; entries: TrackerEntry[]; onOpen: () => void }) => {
  const { t } = useTranslation();
  const line = useMemo(() => {
    const today = iso(new Date()), s = periodState(trackers, entries, today), { next } = cycleInfo(trackers, entries, today);
    return s.today ? t("period.dayN", { n: s.day }) : !next ? t("period.markLastBtn") : next > today ? t("period.nextAround", { date: dayMonth(next) }) : t("period.anyDay");
  }, [trackers, entries, t]);
  return (
    <button type="button" data-world-period onClick={() => { haptics.tap(); onOpen(); }} className="surface mx-4 mt-1.5 flex min-h-[52px] items-center gap-2.5 rounded-[16px] px-3 py-1.5 text-left transition-transform active:scale-[0.98]" style={{ width: "calc(100% - 32px)" }}>
      <Droplet className="h-5 w-5 shrink-0" stroke={PERIOD_ROSE} fill={PERIOD_ROSE} aria-hidden="true" />
      <span className="min-w-0 flex-1">
        <span className="block text-ms-small font-bold leading-[1.25]">{t("period.calendar")}</span>
        <span data-world-period-line className="block text-ms-small font-semibold leading-[1.25] text-muted-foreground">{line}</span>
      </span>
      <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" strokeWidth={2.4} />
    </button>
  );
};

/** The calendar itself: in its own page, and on Today for whoever keeps only the calendar (inline). */
export const PeriodDays = ({ open = true, inline = false, onClose, children }: { open?: boolean; inline?: boolean; onClose?: () => void; children?: ReactNode }) => {
  const { t } = useTranslation();
  const [data, setData] = useState<{ trackers: Tracker[]; entries: TrackerEntry[] } | null>(null);
  const [month, setMonth] = useState(() => startOfMonth(new Date()));
  // the last tap: which days it marked, with a way back
  const [change, setChange] = useState<PeriodChange | null>(null);
  useEffect(() => {
    if (!open) return;
    setChange(null);
    setMonth(startOfMonth(new Date()));
    let live = true;
    const load = () => { Promise.all([getTrackers(), getEntries()]).then(([trackers, entries]) => { if (live) setData({ trackers, entries }); }).catch(() => undefined); };
    load();
    window.addEventListener("memap-entries-changed", load);
    return () => { live = false; window.removeEventListener("memap-entries-changed", load); };
  }, [open]);

  const today = iso(new Date());
  const { on, hurt, soon, info, state } = useMemo(() => {
    const tr = data?.trackers ?? [], es = data?.entries ?? [], q = periodQuestion(tr);
    const pain = tr.find((x) => !x.archived && templateIdOf(x) === "period-symptoms");
    const yes = (id?: string) => new Set(id ? es.filter((e) => e.trackerId === id && e.value === true).map((e) => e.date) : []);
    const info = cycleInfo(tr, es, today), soon = new Set<string>();
    if (info.next) for (let i = 0; i < info.usual; i++) soon.add(iso(addDays(dayOf(info.next), i)));
    const state = periodState(tr, es, today);
    // the rest of the one going on, up to its usual length
    if (state.open && state.start) for (let i = 0; i < state.usual; i++) { const d = iso(addDays(dayOf(state.start), i)); if (d > today) soon.add(d); }
    return { on: yes(q?.id), hurt: yes(pain?.id), soon, info, state };
  }, [data, today]);
  const left = info.next ? Math.round((dayOf(info.next).getTime() - dayOf(today).getTime()) / 864e5) : null;
  const title = state.today ? t("period.dayN", { n: state.day }) : left === null ? t("period.whenWere") : left > 0 ? t("period.inDays", { count: left }) : t("period.anyDay");
  const months = Array.from({ length: 12 }, (_, i) => startOfMonth(subMonths(new Date(), 11 - i)));
  const Key = ({ color, label }: { color: string; label: string }) => <span className="flex items-center gap-1.5"><i className="h-3.5 w-3.5 rounded-full" style={{ background: color }} />{label}</span>;

  return (
      <div data-period-calendar={inline ? "today" : "page"} className={inline ? "flex flex-col pb-4" : "flex min-h-0 flex-1 flex-col overflow-y-auto px-4 pb-10"}>
        <p className="text-ms-main font-semibold text-muted-foreground">{t("period.calendar")}</p>
        <h2 data-period-title className="mt-0.5 text-ms-title font-bold leading-tight tracking-tight">{data ? title : " "}</h2>
        {!state.today && info.next && left !== null && left > 0 && <p data-period-next-date className="mt-1 text-ms-main font-semibold text-muted-foreground">{t("period.around", { date: dayMonth(info.next) })}</p>}

        <div className="surface mt-4 rounded-[20px] px-3 pb-4 pt-2">
          {/* what to do, above the days; after a tap, what it did */}
          <div data-period-line className="flex min-h-[56px] items-center gap-3 px-1" aria-live="polite">
            {change ? <>
              <p data-period-done className="min-w-0 flex-1 text-ms-main font-bold leading-snug">{t(change.on ? "period.marked" : "period.takenOff", { days: span(change.from, change.to) })}</p>
              <button type="button" data-period-undo onClick={() => { haptics.tap(); void change.undo(); setChange(null); }} className="h-11 shrink-0 text-ms-main font-bold text-[hsl(var(--coin-teal))]">{t("period.undo")}</button>
            </> : <p className="text-ms-lead font-bold leading-snug">{t("period.tapFirst")}</p>}
          </div>
          <PeriodMonth month={month} setMonth={setMonth} on={on} soon={soon} hurt={hurt} ahead={2} onDay={(d) => { void togglePeriodDay(d).then((c) => { if (c) { haptics.success(); setChange(c); } }); }} />
          {data && on.size > 0 ? <p className="mt-3 text-center text-ms-small font-semibold text-muted-foreground">{t("period.offHint")}</p>
            : data && onClose && periodPrompt(data.trackers, data.entries) === "last" && <button type="button" data-period-forgot onClick={() => { haptics.tap(); notYet(); window.dispatchEvent(new Event("memap-entries-changed")); onClose(); }} className="mt-2 h-11 w-full text-ms-main font-bold text-muted-foreground">{t("period.unsure")}</button>}
          <div className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1 text-ms-small font-semibold text-muted-foreground">
            {on.size > 0 && <Key color={PERIOD_ROSE} label={t("period.word")} />}
            {soon.size > 0 && <Key color={PALE} label={t("period.legendSoon")} />}
            {[...hurt].some((d) => on.has(d)) && <span className="flex items-center gap-1.5"><i className="grid h-3.5 w-3.5 place-items-center rounded-full" style={{ background: PERIOD_ROSE }}><i className="h-1.5 w-1.5 rounded-full bg-white" /></i>{t("period.legendPain")}</span>}
          </div>
        </div>

        {info.cycle && (
          <div data-period-facts className="mt-3 grid grid-cols-2 gap-3">
            {([[info.usual, "period.lasts"], [info.cycle, "period.every"]] as const).map(([n, k]) => (
              <div key={k} className="surface rounded-[20px] px-4 py-3.5"><p className="text-ms-small font-semibold text-muted-foreground">{t(k)}</p><p className="mt-0.5 text-ms-lead font-bold tabular-nums">{t("period.days", { count: n })}</p></div>
            ))}
          </div>
        )}

        {/* the whole year on one page, a dot a day, as in a paper journal */}
        <div data-period-year className="surface mt-3 rounded-[20px] px-4 py-4">
          <p className="text-ms-lead font-bold">{t("period.year")}</p>
          <div className="mt-3 flex flex-col gap-[5px]" aria-hidden="true">
            {months.map((m) => (
              <button key={iso(m)} type="button" tabIndex={-1} onClick={(e) => { haptics.tap(); setMonth(m); (e.currentTarget.closest(inline ? "main" : "[data-period-calendar]") as HTMLElement | null)?.scrollTo({ top: 0, behavior: "smooth" }); }} className="flex h-[18px] w-full items-center gap-2">
                <span className="w-9 shrink-0 text-left text-ms-small font-semibold leading-none text-muted-foreground">{cap(format(m, "LLL", { locale: locale() }).replace(".", ""))}</span>
                <span className="grid min-w-0 flex-1 items-center gap-[2px]" style={{ gridTemplateColumns: "repeat(31, minmax(0, 1fr))" }}>
                  {Array.from({ length: endOfMonth(m).getDate() }, (_, i) => { const d = iso(addDays(m, i)); return <i key={i} className={cn("aspect-square rounded-full", !on.has(d) && !soon.has(d) && (d > today ? "bg-foreground/[0.05]" : "bg-foreground/[0.13]"))} style={on.has(d) ? { background: PERIOD_ROSE } : soon.has(d) ? { background: PALE } : undefined} />; })}
                </span>
              </button>
            ))}
          </div>
        </div>
        {children}
      </div>
  );
};

export const PeriodCalendar = ({ open, onClose }: { open: boolean; onClose: () => void }) => {
  const { t } = useTranslation();
  return (
    <FullPage open={open} onOpenChange={(o) => { if (!o) onClose(); }} backLabel={t("common.back")} ariaTitle={t("period.calendar")} layer={30}>
      <PeriodDays open={open} onClose={onClose} />
    </FullPage>
  );
};
