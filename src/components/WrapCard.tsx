// The cards of the Reports sheet: "Your 2026" and "Your December" in purple, the PDF and the picture of the world in the
// app's own light; each with its picture (her note, Dec 25 2026). The same cards stand under the week report.
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import planetDay from "@/assets/globe/planet-day.webp";
import reportPages from "@/assets/report-pages.webp";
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

/** a light card of the same height, with a picture on the right; ball: the picture is the planet */
export const PicCard = ({ name, pic, ball = false, title, line, onClick }: { name: string; pic: string; ball?: boolean; title: string; line: string; onClick: () => void }) => (
  <button type="button" data-share={name} onClick={onClick} className="surface relative flex min-h-[96px] w-full flex-col justify-center overflow-hidden rounded-[20px] py-3 pl-4 pr-[112px] text-left active:scale-[0.99]">
    <img src={pic} alt="" aria-hidden="true" className={`pointer-events-none absolute top-1/2 -translate-y-1/2 ${ball ? "-right-10 h-[136px] w-[136px] rounded-full object-cover shadow-[0_0_30px_4px_rgba(190,170,255,0.45)]" : "right-4 h-[84px] w-[84px] object-contain"}`} />
    <span className="text-ms-main font-bold leading-snug">{title}</span>
    <span className="text-ms-small font-semibold text-muted-foreground">{line}</span>
  </button>
);

export const PdfCard = ({ onClick }: { onClick: () => void }) => {
  const { t } = useTranslation();
  return <PicCard name="report" pic={reportPages} title={t("map.shareReport")} line={t("map.shareReportLine")} onClick={onClick} />;
};
