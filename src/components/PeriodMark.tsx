// The period is marked, not asked about every evening (her note, Dec 28 2026; src/lib/periodMark.ts): one button under
// the week on Today. "Period started" → which day; while it goes on "Period · day 2" → which day was the last one.
import { useState } from "react";
import { Droplet, Pencil } from "lucide-react";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import type { Tracker, TrackerEntry } from "@/types/tracker";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { formatDate } from "@/lib/dateFormat";
import { isoLocal } from "@/lib/doors";
import { haptics } from "@/lib/haptics";
import { endPeriod, periodButtonNew, periodButtonSeen, periodState, removePeriod, startPeriod } from "@/lib/periodMark";
import { cn } from "@/lib/utils";

export const PERIOD_ROSE = "hsl(340 62% 60%)";
/** How far back a start or an end can be picked here; an older day is changed in its own window. */
const BACK = 7;

/** The last days to pick from, today first: "Today", "Yesterday", "Sat 26". */
const lastDays = () => Array.from({ length: BACK }, (_, n) => { const d = new Date(); d.setDate(d.getDate() - n); return isoLocal(d); });
const dayName = (t: TFunction, lang: string, d: string, i: number) => {
  if (i === 0) return t("common.today");
  if (i === 1) return t("period.yesterday");
  const at = new Date(d + "T00:00:00"), w = formatDate(at, lang, { weekday: "short" }).replace(".", "");
  return `${w.charAt(0).toUpperCase()}${w.slice(1)} ${at.getDate()}`;
};
const pillClass = "surface flex h-10 max-w-full items-center gap-2 rounded-full px-4 text-ms-small font-bold";
const Drop = ({ on }: { on: boolean }) => <Droplet className="h-4 w-4 shrink-0" stroke={PERIOD_ROSE} fill={on ? PERIOD_ROSE : "none"} strokeWidth={2.6} aria-hidden="true" />;

/** A small picture of Today's top: the week and, under it, the button (her note, Dec 28 2026: «Какую кнопку?» — the
 *  button alone in the card looked like one to tap right there). A picture: nothing in it can be tapped. */
const WhereItIs = ({ lang, label, on, title }: { lang: string; label: string; on: boolean; title: string }) => {
  const now = new Date(), mon = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
  const week = Array.from({ length: 7 }, (_, i) => new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + i));
  return (
    <div data-period-where aria-hidden="true" className="how-sea pointer-events-none mt-3 rounded-[18px] px-3 pb-5 pt-3">
      <p className="text-center text-ms-small font-bold text-foreground/80">{title}</p>
      <div className="mt-2 grid grid-cols-7">
        {week.map((d) => {
          const today = isoLocal(d) === isoLocal(now);
          return (
            <span key={d.getDate()} className="flex flex-col items-center gap-1 text-ms-small font-semibold text-foreground/70">
              {formatDate(d, lang, { weekday: "short" }).replace(".", "")}
              <span className={cn("flex h-7 w-7 items-center justify-center rounded-full tabular-nums", today ? "bg-[hsl(var(--coin-teal))] text-white" : "bg-card/50")}>{d.getDate()}</span>
            </span>
          );
        })}
      </div>
      <div className="mt-3.5 flex justify-center"><span className={cn(pillClass, "glow-hint")}><Drop on={on} /><span className="truncate">{label}</span></span></div>
    </div>
  );
};

export interface PeriodStart { now: boolean | null; from: string | null }
/** The first start (her note, Dec 28 2026: whoever has it right now didn't see how to mark it): "Is your period on now?",
 *  then its first day, and the button itself, as it will stand on Today. */
export const PeriodNow = ({ value, onChange }: { value: PeriodStart; onChange: (v: PeriodStart) => void }) => {
  const { t, i18n } = useTranslation();
  const days = lastDays();
  const pick = "h-12 rounded-[16px] text-ms-main font-bold";
  const look = (on: boolean) => cn(pick, on ? "pick-on bg-card" : "bg-foreground/[0.05]");
  const shown = value.now === false ? t("period.start") : value.from ? t("period.on", { n: days.indexOf(value.from) + 1 }) : null;
  return (
    <div data-period-now className="surface mb-3 mt-1 rounded-[20px] px-4 py-4">
      <p className="text-ms-lead font-bold leading-snug">{t("period.nowAsk")}</p>
      <div className="mt-3 grid grid-cols-2 gap-3">
        {[true, false].map((v) => (
          <button key={String(v)} type="button" data-period-now-is={v ? "yes" : "no"} data-onb-interactive aria-pressed={value.now === v}
            onClick={() => { haptics.tap(); onChange({ now: v, from: v ? value.from : null }); }} className={look(value.now === v)}>{t(v ? "period.nowYes" : "period.nowNo")}</button>
        ))}
      </div>
      {/* the day picked: one line, so the picture below is in view; a tap opens the days again */}
      {value.now && value.from && (
        <button type="button" data-period-change data-onb-interactive onClick={() => { haptics.tap(); onChange({ now: true, from: null }); }}
          className="mt-3 flex min-h-[44px] w-full items-center gap-2 text-left text-ms-main font-bold">
          <span className="min-w-0 flex-1">{t("period.whenStart")}</span>
          <span className="text-[hsl(var(--coin-teal))]">{dayName(t, i18n.language, value.from, days.indexOf(value.from))}</span>
          <Pencil className="h-4 w-4 shrink-0 text-[hsl(var(--coin-teal))]" strokeWidth={2.6} aria-hidden="true" />
        </button>
      )}
      {value.now && !value.from && (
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
      {shown && (
        <div data-period-preview className={cn("animate-fade-in", value.now ? "mt-1" : "mt-4")}>
          <p className="text-ms-main font-bold leading-snug">{t(value.now ? "period.tapEnd" : "period.tapStart")}</p>
          <WhereItIs lang={i18n.language} label={shown} on={!!value.now} title={t("period.where")} />
        </div>
      )}
    </div>
  );
};

export const PeriodMark = ({ trackers, entries }: { trackers: Tracker[]; entries: TrackerEntry[] }) => {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const today = isoLocal(new Date());
  const s = periodState(trackers, entries, today);
  // on: going on, or its last day is today
  const on = !!s.start && (s.open || s.last === today);
  const label = !on ? t("period.start") : s.open ? t("period.on", { n: s.day }) : t("period.lastDay");
  // the sheet keeps its question while it closes (the mark changes at the tap)
  const [asked, setAsked] = useState<"start" | "end">("start");

  const days = lastDays().filter((d) => asked === "start" || (!!s.start && d >= s.start));
  const act = (run: () => Promise<void>) => { haptics.success(); setOpen(false); void run(); };
  return (
    <div className="flex justify-center pb-2">
      <button type="button" data-period-pill={on ? "on" : "off"} onClick={() => { haptics.tap(); periodButtonSeen(); setAsked(on ? "end" : "start"); setOpen(true); }}
        className={cn(pillClass, "active:scale-[0.98]", periodButtonNew() && "glow-hint")}>
        <Drop on={on} />
        <span className="truncate">{label}</span>
      </button>
      <BottomSheet open={open} onOpenChange={setOpen} className="h-auto max-h-[88vh]" ariaTitle={t(asked === "start" ? "period.whenStart" : "period.whenEnd")}>
        <div data-period-sheet={asked} className="flex min-h-0 flex-1 flex-col overflow-y-auto px-5 pb-8">
          <p className="pr-10 pt-1 text-ms-title font-bold leading-tight tracking-tight">{t(asked === "start" ? "period.whenStart" : "period.whenEnd")}</p>
          <div className="mt-5 grid grid-cols-6 gap-3">
            {days.map((d, i) => (
              <button key={d} type="button" data-period-day={d} onClick={() => act(() => (asked === "start" ? startPeriod(d) : endPeriod(d)))}
                className={cn("quiet-btn min-h-[52px] !rounded-[16px] !px-2", i < 2 ? "col-span-3" : "col-span-2")}>{dayName(t, i18n.language, d, i)}</button>
            ))}
          </div>
          {asked === "start" ? (
            <p className="mt-5 text-ms-main font-medium leading-snug text-muted-foreground">{t("period.whenStartLine")}</p>
          ) : (
            <div className="mt-5 flex flex-col gap-1">
              {!s.open && <button type="button" data-period-goes-on onClick={() => act(() => startPeriod(today))} className="raised-btn w-full justify-center">{t("period.goesOn")}</button>}
              <button type="button" data-period-remove onClick={() => act(() => removePeriod())} className="h-12 w-full text-ms-main font-semibold text-muted-foreground">{t("period.remove")}</button>
            </div>
          )}
        </div>
      </BottomSheet>
    </div>
  );
};
