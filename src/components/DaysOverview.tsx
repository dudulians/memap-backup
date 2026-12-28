// Calendar, chart and lighthouses on view (Aurora, Nov 2 2026; her note:
// "календари и чарты и действия наблюдения слишком спрятаны… сразу
// показывала бы мультики и инфографикой, как заполнится календарь и график
// волной, а потом уже в статику как есть"). Three small cards at the top of
// the Map. Each first plays how it fills (the month fills cell by cell, the
// line runs as a wave), then settles on her real days. Tap opens the full
// one. Reduce Motion: the real state at once.
// Nov 3 2026 (her brief): about 12% more compact, less empty space.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Tracker, TrackerEntry } from "@/types/tracker";
import { getDoorState, isoLocal } from "@/lib/doors";
import { calendarOnly } from "@/lib/periodMark";
import { isHardAnswer, isNeutralQuestion, mapPic } from "@/lib/islands";
import { litTrackers } from "@/lib/lighthouses";
import { answeredEvenings, SHAPING_EVENINGS } from "@/lib/actionPoints";
import { haptics } from "@/lib/haptics";
import { Link2, Sprout } from "lucide-react";
import { currentExperiment, experimentDay, EXPERIMENT_DAYS, periodTry, tryDayLine, finishedExperiments, runningExperiments } from "@/lib/experiments";
import { cn } from "@/lib/utils";
import { goalText, hasEarly, nextGoal } from "@/lib/earlyFinding";
import { smooth } from "./ChartViews";
import { doneActions } from "@/lib/actionLog";
import { isFree } from "@/lib/plus";
import { glows, markGlowSeen, type GlowPart } from "@/lib/glowHints";

const reduced = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** 0..1 over `ms`, once, after mount. */
const useProgress = (ms: number, delay = 0) => {
  const [p, setP] = useState(() => (reduced() ? 1 : 0));
  useEffect(() => {
    if (reduced()) return;
    let raf = 0;
    const t0 = performance.now() + delay;
    const tick = (now: number) => {
      const k = Math.min(1, Math.max(0, (now - t0) / ms));
      setP(k);
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [ms, delay]);
  return p;
};
const ease = (k: number) => 1 - Math.pow(1 - k, 3);

/** The 4 parts of the app as a light row over the map (her pick, Nov 6 2026,
 *  board 76 A): My days (calendar + chart) · Links · When to act · What helps. */
/** the words on the four tiles, to know when they changed */
const spansText = (el: HTMLElement) => [...el.querySelectorAll("[data-tile-words]")].map((s) => s.textContent).join("|");

export const DaysOverview = ({ trackers, entries, onOpen, links = 0, onHelps }: {
  trackers: Tracker[];
  entries: TrackerEntry[];
  onOpen: (section: "overview" | "trends" | "signals" | "findings") => void;
  /** links found now (linkWorthShowing) */
  links?: number;
  /** What helps: the try now, or pick one */
  onHelps?: () => void;
}) => {
  // tasks marked Done (Nov 10 2026): What helps keeps them, the tile counts them when no test is there to tell
  const doneN = doneActions().length;
  const { t } = useTranslation();
  const live = useMemo(() => trackers.filter((tr) => !tr.archived && tr.source !== "play"), [trackers]);
  // on the Links tile until the first link: the early finding, or how far it is
  const early = useMemo(() => links === 0 && hasEarly(trackers, entries), [links, trackers, entries]);

  // What a day was (Nov 6 2026, the colours turned red / green: "any hard answer"
  // made nearly every day red with many questions): her main question decides
  // when it was answered; otherwise most of the day's answers do.
  const dayLook = useMemo(() => {
    // wishes and decisions have no good or bad answer: they don't colour a day
    const byId = new Map(live.filter((tr) => !isNeutralQuestion(tr)).map((tr) => [tr.id, tr]));
    const main = getDoorState()?.trackerId;
    const byDay = new Map<string, TrackerEntry[]>();
    for (const e of entries) if (byId.has(e.trackerId)) byDay.set(e.date, [...(byDay.get(e.date) ?? []), e]);
    return (iso: string): "none" | "hard" | "calm" => {
      const es = byDay.get(iso) ?? [];
      if (es.length === 0) return "none";
      const m = main ? es.find((e) => e.trackerId === main) : undefined;
      if (m) return isHardAnswer(byId.get(m.trackerId)!, m.value) ? "hard" : "calm";
      const hard = es.filter((e) => isHardAnswer(byId.get(e.trackerId)!, e.value)).length;
      return hard * 2 > es.length ? "hard" : "calm";
    };
  }, [live, entries]);

  // The last 4 weeks as a calendar (her note, Nov 6 2026: "дотс как календарь с
  // датами"): Monday first, the date in each day; days after today stay empty.
  const cal = useMemo(() => {
    const now = new Date();
    const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7) - 21);
    return Array.from({ length: 28 }, (_, i) => {
      const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
      const iso = isoLocal(d);
      return { iso, n: d.getDate(), future: d > now, today: iso === isoLocal(now), look: d > now ? ("none" as const) : dayLook(iso) };
    });
  }, [dayLook]);
  const month = cal.map((c) => c.look);

  // Hard days per week, the last 8 weeks (oldest first), by the same rule.
  const weeks = useMemo(() => Array.from({ length: 8 }, (_, w) => {
    let n = 0;
    for (let d = 0; d < 7; d++) {
      const day = new Date();
      day.setDate(day.getDate() - ((7 - w) * 7 + d));
      if (dayLook(isoLocal(day)) === "hard") n++;
    }
    return n;
  }), [dayLook]);

  const lit = useMemo(() => litTrackers(trackers, entries).size, [trackers, entries]);
  const rules = live.filter((tr) => tr.threshold > 0).length;
  // No "all calm" before a week of evenings (Nov 5 2026): it's still taking shape.
  const shaping = useMemo(() => answeredEvenings(trackers, entries) < SHAPING_EVENINGS, [trackers, entries]);

  // Calendar: cells fill one by one (as if every day were answered), then
  // turn into her real days.
  const fill = useProgress(900, 150);
  const settle = useProgress(500, 1250);
  // Chart: a wave runs across, then eases into her real line.
  const wave = useProgress(1100, 300);
  const toReal = useProgress(700, 1500);

  const W = 88, H = 38;
  const max = Math.max(4, ...weeks);
  const pts = weeks.map((v, i) => {
    const x = (i / (weeks.length - 1)) * W;
    const waveY = H / 2 + Math.sin(i * 1.3 + 0.6) * (H / 3);
    const realY = H - 4 - (v / max) * (H - 8);
    const y = waveY + (realY - waveY) * ease(toReal);
    return [x, y] as const;
  });
  // The same smooth line as the Charts (her Nov 3 note: one style everywhere).
  const d = smooth(pts.map(([x, y]) => [x, y] as [number, number]));
  const len = useRef(260);

  // the last 2 weeks, oldest first: a picture, no dates (her v74 rule for this card)
  const twoWeeks = useMemo(() => Array.from({ length: 14 }, (_, i) => {
    const d = new Date(); d.setDate(d.getDate() - (13 - i));
    return dayLook(isoLocal(d));
  }), [dayLook]);
  const test = currentExperiment();
  const running = runningExperiments();
  const tried = finishedExperiments().length;
  // the test that ends first: how many days it has left
  // (one for period days has no date for its end)
  const dated = running.filter((x) => !periodTry(x));
  const endsIn = dated.length ? Math.min(...dated.map((x) => Math.max(0, EXPERIMENT_DAYS - experimentDay(x) + 1))) : 0;
  // the parts glow until each is opened once, after the World tab itself (glowHints.ts, her note Nov 10 2026)
  const [, setGlowTick] = useState(0);
  useEffect(() => {
    const on = () => setGlowTick((k) => k + 1);
    window.addEventListener("memap-glow-changed", on);
    return () => window.removeEventListener("memap-glow-changed", on);
  }, []);
  const answered = entries.length > 0;
  const glowOf = (p: GlowPart) => (glows(p, answered) ? " glow-hint" : "");
  const card = "surface flex min-w-0 flex-1 flex-col items-start rounded-[16px] px-2 pb-2 pt-1.5 text-left active:scale-[0.97] transition-transform";
  const open = (s: "overview" | "trends" | "signals" | "findings") => { haptics.tap(); markGlowSeen(s === "trends" ? "overview" : s); onOpen(s); };
  // Four in a row, unless a word cannot fit a quarter of the row: then two by two, so every word stays whole (her note,
  // Dec 19 2026: in Russian "действовать", "последние", "изменение" were cut on every iPhone but the largest)
  const tilesRef = useRef<HTMLDivElement>(null);
  const [two, setTwo] = useState(false);
  const words = useRef("");
  useLayoutEffect(() => {
    const el = tilesRef.current;
    if (!el) return;
    const check = () => {
      const ctx = document.createElement("canvas").getContext("2d");
      const spans = [...el.querySelectorAll<HTMLElement>("[data-tile-words]")];
      if (!ctx || !spans.length) return;
      // a quarter of the row (px-4 on both sides, three 6px gaps), less the card's own 8px on each side
      const inner = (el.clientWidth - 32 - 18) / 4 - 16;
      let widest = 0;
      for (const s of spans) {
        const cs = getComputedStyle(s);
        ctx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
        for (const w of (s.textContent ?? "").split(/\s+/)) widest = Math.max(widest, ctx.measureText(w).width);
      }
      setTwo(widest > inner);
    };
    const now = spansText(el);
    if (now !== words.current) { words.current = now; check(); }
    void document.fonts?.ready.then(check);
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  });
  const head = (k: string) => <span data-tile-words className={cn("line-clamp-2 text-ms-small font-bold leading-[1.2]", !two && "min-h-[30px]")}>{t(k)}</span>;
  const sub = (s: string) => <span data-tile-words className="mt-0.5 line-clamp-3 w-full text-ms-small font-semibold leading-[1.2] text-muted-foreground">{s}</span>;

  return (
    <div ref={tilesRef} data-world-tiles data-two={two || undefined} className={two ? "grid grid-cols-2 gap-1.5 px-4" : "flex gap-1.5 px-4"}>
      <button type="button" className={card + glowOf("overview")} onClick={() => open("overview")} data-tour="calendar">
        {head("world4.myDays")}
        <span className="mt-1 grid grid-cols-7 gap-[2.5px]" aria-hidden="true">
          {twoWeeks.map((m, i) => {
            const on = fill * 14 > i;
            const real = settle > 0 ? m : "calm";
            const bg = !on ? "hsl(var(--foreground) / 0.07)" : real === "hard" ? "hsl(var(--strong))" : real === "calm" ? "hsl(var(--balanced))" : "hsl(var(--foreground) / 0.08)";
            return <span key={i} className="h-[7px] w-[7px] rounded-full" style={{ background: bg, transition: "background-color 300ms" }} />;
          })}
        </span>
        {sub(t("world4.last2weeks"))}
      </button>
      <button type="button" className={card + glowOf("findings")} onClick={() => open("findings")} data-tour="links-card">
        {head("world4.links")}
        <span className="mt-1 flex h-[17px] items-center gap-1 text-ms-main font-bold tabular-nums">
          <Link2 className="h-4 w-4 text-[hsl(var(--data-a))]" strokeWidth={2.6} />{links > 0 ? links : null}
        </span>
        {/* whole words, no "0 · …" or "12 found" (QA, Nov 8 2026) */}
        {/* the same countdown as Today's header (walk, Nov 14 2026: "in about 2 evenings" there, "in 1–2 weeks" here) */}
        {sub(links > 0 ? t("world4.found", { count: links }) : calendarOnly(trackers) ? t("period.linksNeed") : early ? t("early.tile") : (() => { const goal = nextGoal(trackers, entries); return goal ? goalText(t, goal) : t("path.next4.linksWait"); })())}
      </button>
      <button type="button" className={card + glowOf("signals")} onClick={() => open("signals")} data-tour="actions">
        {head("world4.whenToAct")}
        <span className="mt-1 flex h-[17px] items-center gap-1 text-ms-main font-bold tabular-nums">
          <img src={mapPic("lighthouse")} alt="" width={14} height={18} className={lit > 0 ? "drop-shadow-[0_0_6px_hsl(44_96%_60%/0.9)]" : "opacity-60 grayscale"} />{lit > 0 ? lit : null}
        </span>
        {sub(lit > 0 ? t("world4.needYou", { count: lit }) : isFree() ? t("plus.name") : shaping ? t("world4.shaping") : rules > 0 ? t("world4.noneYet") : t("world4.setRule"))}
      </button>
      <button type="button" className={card + glowOf("helps")} onClick={() => { haptics.tap(); markGlowSeen("helps"); onHelps?.(); }} data-tour="helps">
        {head("world4.whatHelps")}
        <span className="mt-1 flex h-[17px] items-center gap-1 text-ms-main font-bold tabular-nums">
          <Sprout className="h-4 w-4 text-[hsl(var(--coin-teal))]" strokeWidth={2.6} />
          {running.length > 1 ? running.length : test ? null : tried > 0 ? tried : doneN > 0 ? doneN : null}
        </span>
        {sub(running.length > 1 && dated.length > 0 ? t("world4.nextEnds", { count: endsIn }) : test ? tryDayLine(t, test) : tried > 0 ? t("world4.tried", { count: tried }) : doneN > 0 ? t("world4.doneSteps", { count: doneN }) : t("world4.tryOne"))}
      </button>
    </div>
  );
};
