// The period is marked, not asked about every evening (her note, Dec 28 2026; src/lib/periodMark.ts): one button under
// the week on Today. "Period started" → which day; while it goes on "Period · day 2" → which day was the last one.
import { useState } from "react";
import { Droplet } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { Tracker, TrackerEntry } from "@/types/tracker";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { formatDate } from "@/lib/dateFormat";
import { isoLocal } from "@/lib/doors";
import { haptics } from "@/lib/haptics";
import { endPeriod, periodState, removePeriod, startPeriod } from "@/lib/periodMark";
import { cn } from "@/lib/utils";

export const PERIOD_ROSE = "hsl(340 62% 60%)";
/** How far back a start or an end can be picked here; an older day is changed in its own window. */
const BACK = 7;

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

  const back = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return isoLocal(d); };
  const days = Array.from({ length: BACK }, (_, i) => back(i)).filter((d) => asked === "start" || (!!s.start && d >= s.start));
  const name = (d: string, i: number) => {
    if (i === 0) return t("common.today");
    if (i === 1) return t("period.yesterday");
    const at = new Date(d + "T00:00:00"), w = formatDate(at, i18n.language, { weekday: "short" }).replace(".", "");
    return `${w.charAt(0).toUpperCase()}${w.slice(1)} ${at.getDate()}`;
  };
  const act = (run: () => Promise<void>) => { haptics.success(); setOpen(false); void run(); };
  return (
    <div className="flex justify-center pb-2">
      <button type="button" data-period-pill={on ? "on" : "off"} onClick={() => { haptics.tap(); setAsked(on ? "end" : "start"); setOpen(true); }}
        className="surface flex h-10 max-w-full items-center gap-2 rounded-full px-4 text-ms-small font-bold active:scale-[0.98]">
        <Droplet className="h-4 w-4 shrink-0" stroke={PERIOD_ROSE} fill={on ? PERIOD_ROSE : "none"} strokeWidth={2.6} aria-hidden="true" />
        <span className="truncate">{label}</span>
      </button>
      <BottomSheet open={open} onOpenChange={setOpen} className="h-auto max-h-[88vh]" ariaTitle={t(asked === "start" ? "period.whenStart" : "period.whenEnd")}>
        <div data-period-sheet={asked} className="flex min-h-0 flex-1 flex-col overflow-y-auto px-5 pb-8">
          <p className="pr-10 pt-1 text-ms-title font-bold leading-tight tracking-tight">{t(asked === "start" ? "period.whenStart" : "period.whenEnd")}</p>
          <div className="mt-5 grid grid-cols-6 gap-3">
            {days.map((d, i) => (
              <button key={d} type="button" data-period-day={d} onClick={() => act(() => (asked === "start" ? startPeriod(d) : endPeriod(d)))}
                className={cn("quiet-btn min-h-[52px] !rounded-[16px] !px-2", i < 2 ? "col-span-3" : "col-span-2")}>{name(d, i)}</button>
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
