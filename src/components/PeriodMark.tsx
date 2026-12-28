// Today and the period (Dec 28 2026: a button lit there all month was strange, and a calendar nobody could find was no
// better). While none is marked: "Mark your last period", straight to the calendar. Then "Did your period start?", only
// around the expected days. Any other day is marked in the period calendar (PeriodCalendar.tsx). When it is longer than usual, the evening asks if it is still going (periodMark.ts).
import { useState } from "react";
import { Droplet, Pencil } from "lucide-react";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { startOfMonth } from "date-fns";
import type { Tracker, TrackerEntry } from "@/types/tracker";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { avatarUrl, getAvatar, DEFAULT_AVATAR } from "@/lib/avatar";
import { formatDate } from "@/lib/dateFormat";
import { isoLocal } from "@/lib/doors";
import { haptics } from "@/lib/haptics";
import { firstExpected, notYet, periodPrompt, startPeriod } from "@/lib/periodMark";
import { cn } from "@/lib/utils";
import { dayMonth, PERIOD_ROSE, PeriodMonth } from "./PeriodCalendar";

export { PERIOD_ROSE };
/** How far back a start can be picked here; an older day is marked in the calendar. */
const BACK = 7;
/** The last days to pick from, today first: "Today", "Yesterday", "Sat 26". */
const lastDays = () => Array.from({ length: BACK }, (_, n) => { const d = new Date(); d.setDate(d.getDate() - n); return isoLocal(d); });
const dayName = (t: TFunction, lang: string, d: string, i: number) => {
  if (i === 0) return t("common.today");
  if (i === 1) return t("period.yesterday");
  const at = new Date(d + "T00:00:00"), w = formatDate(at, lang, { weekday: "short" }).replace(".", "");
  return `${w.charAt(0).toUpperCase()}${w.slice(1)} ${at.getDate()}`;
};
export const openPeriodCalendar = () => window.dispatchEvent(new Event("memap-open-period"));

/** now: on right now; from: its first day; last: the first day of the last one; unsure: "I don't remember" */
export interface PeriodStart { now: boolean | null; from: string | null; last?: string | null; unsure?: boolean }
/** Enough is said to go on. */
export const periodSaid = (v: PeriodStart) => v.now === null || (v.now ? !!v.from : !!v.last || !!v.unsure);

/** The first start: "Is your period on now?" → its first day, or the first day of the last one, so MeMap knows around when
 *  to ask. Then, in a line, what happens next and where the calendar is. */
export const PeriodNow = ({ value, onChange, only = false }: { value: PeriodStart; onChange: (v: PeriodStart) => void; /** no questions: nothing is asked later either */ only?: boolean }) => {
  const { t, i18n } = useTranslation();
  const days = lastDays();
  const [month, setMonth] = useState(() => startOfMonth(new Date()));
  const look = (on: boolean) => cn("h-12 rounded-[16px] text-ms-main font-bold", on ? "pick-on bg-card" : "bg-foreground/[0.05]");
  const picked = value.now ? value.from : value.last;
  const said = value.now !== null && periodSaid(value);
  return (
    <div data-period-now className="surface mb-3 mt-1 rounded-[20px] px-4 py-4">
      <p className="text-ms-lead font-bold leading-snug">{t("period.nowAsk")}</p>
      <div className="mt-3 grid grid-cols-2 gap-3">
        {[true, false].map((v) => (
          <button key={String(v)} type="button" data-period-now-is={v ? "yes" : "no"} data-onb-interactive aria-pressed={value.now === v}
            onClick={() => { haptics.tap(); if (value.now !== v) onChange({ now: v, from: null, last: null }); }} className={look(value.now === v)}>{t(v ? "period.nowYes" : "period.nowNo")}</button>
        ))}
      </div>
      {/* what was said: one line, a tap opens the days again */}
      {said && (
        <button type="button" data-period-change data-onb-interactive onClick={() => { haptics.tap(); onChange({ now: value.now, from: null, last: null }); }}
          className="mt-3 flex min-h-[44px] w-full items-center gap-2 text-left text-ms-main font-bold">
          <span className="min-w-0 flex-1">{t(value.now ? "period.whenStart" : "period.whenLast")}</span>
          <span className="shrink-0 text-[hsl(var(--coin-teal))]">{!picked ? t("period.unsure") : days.indexOf(picked) >= 0 ? dayName(t, i18n.language, picked, days.indexOf(picked)) : dayMonth(picked)}</span>
          <Pencil className="h-4 w-4 shrink-0 text-[hsl(var(--coin-teal))]" strokeWidth={2.6} aria-hidden="true" />
        </button>
      )}
      {value.now === true && !said && (
        <div className="animate-fade-in">
          <p className="mt-4 text-ms-main font-bold">{t("period.whenStart")}</p>
          <div className="mt-2 grid grid-cols-6 gap-2">
            {days.map((d, i) => (
              <button key={d} type="button" data-period-from={d} data-onb-interactive
                onClick={() => { haptics.tap(); onChange({ now: true, from: d }); }} className={cn(look(false), i < 2 ? "col-span-3" : "col-span-2")}>{dayName(t, i18n.language, d, i)}</button>
            ))}
          </div>
        </div>
      )}
      {value.now === false && !said && (
        <div className="animate-fade-in">
          <p className="mt-4 text-ms-main font-bold">{t("period.whenLast")}</p>
          <PeriodMonth month={month} setMonth={setMonth} on={new Set()} back={3} onDay={(d) => onChange({ now: false, from: null, last: d })} />
          <button type="button" data-period-unsure data-onb-interactive onClick={() => { haptics.tap(); onChange({ now: false, from: null, last: null, unsure: true }); }}
            className="mt-2 h-11 w-full text-ms-main font-bold text-muted-foreground">{t("period.unsure")}</button>
        </div>
      )}
      {said && !only && (
        <div data-period-next className="animate-fade-in">
          <p className="text-ms-main font-bold leading-snug">{value.now ? t("period.willCount") : picked ? t("period.willAsk", { date: dayMonth(firstExpected(picked)) }) : t("period.willAskSome")}</p>
          <div className="mt-3 flex items-center gap-3 rounded-[16px] bg-foreground/[0.04] px-3 py-2.5">
            <img src={avatarUrl(getAvatar()) ?? avatarUrl(DEFAULT_AVATAR) ?? ""} alt="" className="h-10 w-10 shrink-0 rounded-full bg-sky-50 object-contain p-0.5" />
            <p className="min-w-0 text-ms-main font-semibold leading-snug">{t("period.whereCalendar")}</p>
          </div>
        </div>
      )}
    </div>
  );
};

export const PeriodMark = ({ trackers, entries }: { trackers: Tracker[]; entries: TrackerEntry[] }) => {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const [, again] = useState(0);
  const asks = periodPrompt(trackers, entries);
  if (!asks && !open) return null;
  const act = (run: () => unknown) => { setOpen(false); void run(); };
  return (
    <div className="flex justify-center pb-2">
      {asks && (
        <button type="button" data-period-ask data-asks={asks} onClick={() => { haptics.tap(); if (asks === "last") openPeriodCalendar(); else setOpen(true); }}
          className="surface flex h-10 max-w-full items-center gap-2 rounded-full px-4 text-ms-small font-bold active:scale-[0.98]">
          <Droplet className="h-4 w-4 shrink-0" stroke={PERIOD_ROSE} fill="none" strokeWidth={2.6} aria-hidden="true" />
          <span className="truncate">{t(asks === "last" ? "period.markLastBtn" : "period.didStart")}</span>
        </button>
      )}
      <BottomSheet open={open} onOpenChange={setOpen} className="h-auto max-h-[88vh]" ariaTitle={t("period.didStart")}>
        <div data-period-sheet className="flex min-h-0 flex-1 flex-col overflow-y-auto px-5 pb-8">
          <p className="pr-10 pt-1 text-ms-title font-bold leading-tight tracking-tight">{t("period.whenStart")}</p>
          <div className="mt-5 grid grid-cols-6 gap-3">
            {lastDays().map((d, i) => (
              <button key={d} type="button" data-period-day={d} onClick={() => { haptics.success(); act(() => startPeriod(d)); }}
                className={cn("quiet-btn min-h-[52px] !rounded-[16px] !px-2", i < 2 ? "col-span-3" : "col-span-2")}>{dayName(t, i18n.language, d, i)}</button>
            ))}
          </div>
          <button type="button" data-period-not-yet onClick={() => { haptics.tap(); act(() => { notYet(); again((n) => n + 1); }); }} className="raised-btn mt-6 w-full justify-center">{t("period.notYet")}</button>
          <button type="button" data-period-to-calendar onClick={() => { haptics.tap(); act(() => window.setTimeout(openPeriodCalendar, 250)); }} className="mt-3 h-11 w-full text-ms-main font-bold text-[hsl(var(--coin-teal))]">{t("period.calendar")}</button>
        </div>
      </BottomSheet>
    </div>
  );
};
