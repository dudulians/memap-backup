// The cards of the Reports sheet: "Your 2026" and "Your December" in purple, the PDF and the picture of the world in the
// app's own light; each with its picture (her note, Dec 25 2026). The same cards stand under the week report.
// In the free version the recap and the PDF carry the word Plus and a tap opens the offer (her decision, Dec 25 2026).
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { haptics } from "@/lib/haptics";
import { cn } from "@/lib/utils";
import { PlusTag, useFree } from "@/components/PlusHost";
import planetDay from "@/assets/globe/planet-day.webp";
import reportPages from "@/assets/report-pages.webp";
import { wrapPeriods, wrapYear, type WrapPeriod } from "@/lib/wrapped";
import { monthName, wrapName } from "@/lib/wrapName";
import type { Tracker, TrackerEntry } from "@/types/tracker";

/** one card: every year (or every month) there is enough to tell about, the newest first, and the one it opens on */
export interface WrapDeck { all: WrapPeriod[]; first: WrapPeriod }
export const useWraps = (trackers: Tracker[], entries: TrackerEntry[]): WrapDeck[] =>
  useMemo(() => {
    const { years, months } = wrapPeriods(trackers, entries);
    return [{ all: years, first: wrapYear(years) }, { all: months, first: months[0] }].filter((d): d is WrapDeck => !!d.first);
  }, [trackers, entries]);

/** ‹ › through a list with the newest first: back in time on the left; an end of the list has no arrow */
export const TimeArrows = ({ all, at, onPick, className }: { all: string[]; at: string; onPick: (p: string) => void; className?: string }) => {
  const { t } = useTranslation();
  const i = all.indexOf(at);
  if (all.length < 2) return null;
  return (["earlier", "later"] as const).map((way) => {
    const to = all[way === "earlier" ? i + 1 : i - 1], Icon = way === "earlier" ? ChevronLeft : ChevronRight;
    return (
      <button key={way} type="button" data-time={way} disabled={!to} aria-label={t(`map.${way}`)} onClick={() => { if (to) { haptics.tap(); onPick(to); } }}
        className={cn("grid h-12 w-12 place-items-center rounded-full active:scale-90 disabled:opacity-25", className)}>
        <Icon className="h-7 w-7" strokeWidth={2.8} />
      </button>
    );
  });
};

export const openWrap = (p: WrapPeriod) => window.dispatchEvent(new CustomEvent("memap-wrapped", { detail: p }));

/** the arrows on the planet turn it to any other year or month (her ask, Dec 26 2026) */
export const WrapCard = ({ deck, onOpen }: { deck: WrapDeck; onOpen: (p: WrapPeriod) => void }) => {
  const { t } = useTranslation();
  const free = useFree();
  const [picked, setPicked] = useState<WrapPeriod | null>(null);
  const p = picked && deck.all.includes(picked) ? picked : deck.first;
  return (
    <div className="relative">
    <button type="button" data-share={p.length === 4 ? "wrapped" : "wrapped-month"} onClick={() => onOpen(p)} className="relative flex min-h-[96px] w-full flex-col justify-center overflow-hidden rounded-[20px] bg-[linear-gradient(115deg,#17155A,#4A35B0_45%,#8A56CF_78%,#C99BEE)] px-4 py-3 text-left text-white active:scale-[0.99]">
      <img src={planetDay} alt="" aria-hidden="true" className="pointer-events-none absolute -right-10 top-1/2 h-[136px] w-[136px] -translate-y-1/2 rounded-full object-cover shadow-[0_0_44px_8px_rgba(255,220,250,0.5),inset_-14px_-12px_30px_rgba(40,20,110,0.5)]" />
      <span className="relative max-w-[66%] text-ms-title font-bold leading-tight">{/* the year of an old month goes to the line below, so the card keeps its height */}{t("wrapped.title", { year: p.length === 4 ? p : monthName(p) })}</span>
      <span className="relative text-ms-small font-semibold">{wrapName(p).endsWith(p.slice(0, 4)) && p.length > 4 ? `${p.slice(0, 4)} · ` : ""}{t(p.length === 4 ? "wrapped.line" : "wrapped.lineMonth")}</span>
      {free && <span data-year-plus className="relative mt-1.5 w-fit rounded-full bg-white px-2.5 py-0.5 text-ms-small font-extrabold text-[#2B2470]">{t("plus.tag")}</span>}
    </button>
    <div className="absolute right-0 top-1/2 flex -translate-y-1/2 text-[#17155A]"><TimeArrows all={deck.all} at={p} onPick={setPicked} /></div>
    </div>
  );
};

/** a light card of the same height, with a picture on the right; ball: the picture is the planet */
export const PicCard = ({ name, pic, ball = false, plus = false, title, line, onClick }: { name: string; pic: string; ball?: boolean; plus?: boolean; title: string; line: string; onClick: () => void }) => (
  <button type="button" data-share={name} onClick={onClick} className="surface relative flex min-h-[96px] w-full flex-col justify-center overflow-hidden rounded-[20px] py-3 pl-4 pr-[112px] text-left active:scale-[0.99]">
    <img src={pic} alt="" aria-hidden="true" className={`pointer-events-none absolute top-1/2 -translate-y-1/2 ${ball ? "-right-10 h-[136px] w-[136px] rounded-full object-cover shadow-[0_0_30px_4px_rgba(190,170,255,0.45)]" : "right-4 h-[84px] w-[84px] object-contain"}`} />
    <span className="text-ms-main font-bold leading-snug">{title}</span>
    <span className="text-ms-small font-semibold text-muted-foreground">{line}</span>
    {plus && <span className="mt-1.5 flex"><PlusTag /></span>}
  </button>
);

export const PdfCard = ({ onClick }: { onClick: () => void }) => {
  const { t } = useTranslation();
  const free = useFree();
  return <PicCard name="report" plus={free} pic={reportPages} title={t("map.shareReport")} line={t("map.shareReportLine")} onClick={onClick} />;
};
