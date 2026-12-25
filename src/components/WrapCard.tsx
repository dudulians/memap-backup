// The door to "Your 2026" and "Your December": one purple card, the same in Share, under the week report and over the PDF.
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import planetDay from "@/assets/globe/planet-day.webp";
import { wrapPeriods, wrapYear, type WrapPeriod } from "@/lib/wrapped";
import { wrapName } from "@/lib/wrapName";
import type { Tracker, TrackerEntry } from "@/types/tracker";

/** the year and the newest month there is enough to tell about */
export const useWraps = (trackers: Tracker[], entries: TrackerEntry[]): WrapPeriod[] =>
  useMemo(() => { const { years, months } = wrapPeriods(trackers, entries); return [wrapYear(years), months[0]].filter((p): p is string => !!p); }, [trackers, entries]);

export const openWrap = (p: WrapPeriod) => window.dispatchEvent(new CustomEvent("memap-wrapped", { detail: p }));

export const WrapCard = ({ p, onClick }: { p: WrapPeriod; onClick: () => void }) => {
  const { t } = useTranslation();
  return (
    <button type="button" data-share={p.length === 4 ? "wrapped" : "wrapped-month"} onClick={onClick} className="relative flex min-h-[96px] w-full flex-col justify-center overflow-hidden rounded-[20px] bg-[linear-gradient(115deg,#17155A,#4A35B0_45%,#8A56CF_78%,#C99BEE)] px-4 py-3 text-left text-white active:scale-[0.99]">
      <img src={planetDay} alt="" aria-hidden="true" className="pointer-events-none absolute -right-10 top-1/2 h-[136px] w-[136px] -translate-y-1/2 rounded-full object-cover shadow-[0_0_44px_8px_rgba(255,220,250,0.5),inset_-14px_-12px_30px_rgba(40,20,110,0.5)]" />
      <span className="relative max-w-[66%] text-ms-title font-bold leading-tight">{t("wrapped.title", { year: wrapName(p) })}</span>
      <span className="relative text-ms-small font-semibold">{t(p.length === 4 ? "wrapped.line" : "wrapped.lineMonth")}</span>
    </button>
  );
};
