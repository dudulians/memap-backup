// "Your 2026" (Dec 25 2026, her ask: "вот такой красивый, как Stories", next to the report): full-screen cards about one
// question, swiped or tapped like stories. Lazy: the scene and its pictures load only when it is opened (WrappedHost).
// Cards without a fact in her days are left out (lib/wrapped.ts), so a short history gets a short recap.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { format } from "date-fns";
import { ru as ruLocale } from "date-fns/locale";
import { Check, Share2, X } from "lucide-react";
import planetArt from "@/assets/globe/planet-day.webp";
import boatArt from "@/assets/map/sailboat.webp";
import mark from "@/assets/memap-mark.webp";
import { BRAND_WORDS } from "@/components/ui/brand-mark";
import { answerPast, answerPhrase, cap, ownText, wordsIdOf } from "@/lib/answerPhrases";
import { cardQuestion } from "@/lib/cardText";
import { getDoorState } from "@/lib/doors";
import { art, artOf, islandEvenings } from "@/lib/globeArt";
import { haptics } from "@/lib/haptics";
import { getLanguage } from "@/lib/i18n";
import { buildIslands } from "@/lib/islands";
import { linkHead, linkNumbers, trackerLookup } from "@/lib/linkText";
import { track, useScreen } from "@/lib/analytics";
import type { Note } from "@/lib/notes";
import { shareCard } from "@/lib/shareCard";
import { monthName, wrapName } from "@/lib/wrapName";
import { buildWrap, wrapPeriods, wrapQuestions, type WrapPeriod } from "@/lib/wrapped";
import { wrapPicture } from "@/lib/wrappedArt";
import { createScene, type Scene, type WrapCard } from "@/lib/wrappedScene";
import type { Tracker, TrackerEntry } from "@/types/tracker";
import "./wrapped.css";

const SKY: Record<WrapCard, string> = {
  intro: "#17155A,#3A2FA4 38%,#6B49CC 68%,#A76BDD 90%,#C99BEE", total: "#1A1660,#45309F 40%,#7B47BF 72%,#B270D6",
  month: "#17155A,#3A2FA4 38%,#6B49CC 68%,#A76BDD 90%,#C99BEE", streak: "#0F2358,#235090 40%,#4577BE 70%,#8E86DC",
  weekday: "#1A1660,#45309F 40%,#7B47BF 72%,#B270D6", link: "#17155A,#3A2FA4 38%,#6B49CC 68%,#A76BDD 90%,#C99BEE",
  note: "#0E0F3D,#231F70 50%,#46389A 80%,#7657BE", end: "#17155A,#3A2FA4 38%,#6B49CC 68%,#A76BDD 90%,#C99BEE",
};
const ORDER: WrapCard[] = ["intro", "total", "month", "streak", "weekday", "link", "note", "end"];

/** a long question of her own gets smaller letters instead of running into the picture */
const fit = (s: string) => (s.length > 95 ? "xs" : s.length > 48 ? "sm" : undefined);

/** the big word of a card: one line, smaller when it is long ("По понедельникам") */
const Word = ({ children, title }: { children: string; title?: boolean }) => (
  <p className="word" data-fit={title ? "title" : undefined} style={{ "--len": Math.max(9, children.length) } as React.CSSProperties}>{children}</p>
);

const Count = ({ to, on, calm }: { to: number; on: boolean; calm: boolean }) => {
  const [n, setN] = useState(calm ? to : 0);
  useEffect(() => {
    if (!on || calm) { setN(calm ? to : 0); return; }
    let id = 0; const t0 = performance.now();
    const step = () => { const u = Math.min(1, (performance.now() - t0) / 1300); setN(Math.round(to * (1 - (1 - u) ** 3))); if (u < 1) id = requestAnimationFrame(step); };
    step();
    return () => cancelAnimationFrame(id);
  }, [to, on, calm]);
  return <span aria-label={String(to)}>{n}</span>;
};

interface Props { trackers: Tracker[]; entries: TrackerEntry[]; notes: Note[]; start: WrapPeriod; onClose: () => void }

const Wrapped = ({ trackers, entries, notes, start, onClose }: Props) => {
  const { t } = useTranslation();
  useScreen("wrapped");
  const locale = getLanguage() === "ru" ? ruLocale : undefined;
  const calm = useMemo(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches, []);
  const [year, setYear] = useState(start);
  const periods = useMemo(() => wrapPeriods(trackers, entries), [trackers, entries]);
  const questions = useMemo(() => wrapQuestions(trackers, entries, year), [trackers, entries, year]);
  // her main question first, otherwise the one with the most answers
  const [qid, setQid] = useState(() => questions.find((x) => x.q.id === getDoorState()?.trackerId)?.q.id ?? questions[0]?.q.id);
  // another year or month may not have this question: then its fullest one, and the choice is kept for the way back
  const q = (questions.find((x) => x.q.id === qid) ?? questions[0])?.q;
  const wrap = useMemo(() => (q ? buildWrap(q, trackers, entries, notes, year) : null), [q, trackers, entries, notes, year]);
  const cards = useMemo(() => (wrap ? ORDER.filter((c) => (c === "month" ? wrap.month : c === "streak" ? wrap.streak : c === "weekday" ? wrap.weekday : c === "link" ? wrap.link : c === "note" ? wrap.note : true)) : []), [wrap]);
  const [i, setI] = useState(0);
  const [picking, setPicking] = useState<false | "question" | "period">(false);
  const stage = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), scene = useRef<Scene | null>(null);
  const card = cards[Math.min(i, cards.length - 1)];

  // the year in her language
  const words = useMemo(() => ({
    months: Array.from({ length: 12 }, (_, m) => cap(format(new Date(2024, m, 1), "LLLL", { locale }))),
    weekdays: Array.from({ length: 7 }, (_, d) => cap(format(new Date(2024, 0, 1 + d), locale ? "EEEEEE" : "EEE", { locale }))),
  }), [locale]);
  const link = wrap?.link ? { ...wrap.link, first: wrap.link.first.id, second: wrap.link.second.id } : null;
  const other = wrap?.link ? (wrap.link.first.id === wrap.q.id ? wrap.link.second : wrap.link.first) : null;

  useEffect(() => {
    if (!wrap || !canvas.current || !stage.current) return;
    const ev = islandEvenings(trackers, entries);
    const mine = buildIslands(trackers, entries).map((x) => art(artOf(x.id, ev.get(x.id) ?? 0), false)).filter(Boolean).slice(0, 6);
    const s = createScene(canvas.current, wrap, { planet: planetArt, boat: boatArt, islands: mine, picture: other ? wrapPicture(other) : undefined, noteArt: art("06_snow_peak", false) }, words, calm);
    scene.current = s;
    const fitStage = () => {
      const r = stage.current!.getBoundingClientRect();
      stage.current!.style.setProperty("--w", `${r.width / 100}px`); stage.current!.style.setProperty("--h", `${r.height / 100}px`);
      s.size();
    };
    fitStage();
    window.addEventListener("resize", fitStage);
    return () => { window.removeEventListener("resize", fitStage); s.stop(); scene.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a new question is a new scene; the rest follows from it
  }, [wrap, words, calm]);
  useEffect(() => {
    // under the numbers of the last card, above its buttons
    const place = () => {
      const rows = stage.current?.querySelector<HTMLElement>(".rows"), foot = stage.current?.querySelector<HTMLElement>(".wrapped-foot");
      const said = stage.current?.querySelector<HTMLElement>(".wrapped-card[data-card=total] > :last-child");
      scene.current?.under(said ? said.offsetTop + said.offsetHeight : 0);
      scene.current?.room(rows && foot ? [rows.offsetTop + rows.offsetHeight + 14, foot.offsetTop - 14] : null);
    };
    place();
    if (card) scene.current?.go(card);
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [card, wrap]);

  const go = useCallback((d: number) => {
    if (picking) return;
    setI((k) => { const n = Math.max(0, Math.min(cards.length - 1, k + d)); if (n !== k) haptics.tap(); return n; });
  }, [cards.length, picking]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") go(1);
      if (e.key === "ArrowLeft") go(-1);
      if (e.key === "Escape") { if (picking) setPicking(false); else onClose(); }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [go, onClose, picking]);

  const down = useRef<[number, number] | null>(null);
  const up = (e: React.PointerEvent) => {
    const d = down.current; down.current = null;
    if (!d || picking) return;
    const x = e.clientX - d[0], y = e.clientY - d[1];
    if (y > 90 && y > Math.abs(x) * 1.3) { onClose(); return; }
    if (Math.abs(x) > 35) { go(x < 0 ? 1 : -1); return; }
    if (Math.abs(y) > 20) return;
    const r = stage.current!.getBoundingClientRect();
    go(e.clientX - r.left < r.width * 0.3 ? -1 : 1);
  };

  if (!wrap || !q || !card) return null;
  const past = (yes: boolean) => answerPast(t, q, yes);
  const hits = (count: number) => t("wrapped.such", { count, what: past(true) });
  const month = wrap.month ? words.months[wrap.month.m] : "";
  const monthWhat = t(`wrapped.month_${wrap.polarity}`);
  const weekday = wrap.weekday ? t(`wrapped.weekdays.${wrap.weekday.w}`) : "";
  const name = wrapName(year), today = format(new Date(), "yyyy-MM");
  const title = t(year === today || (year === today.slice(0, 4) && !today.endsWith("-12")) ? "wrapped.soFar" : "wrapped.title", { year: name });
  const pickTitle = picking === "period" ? t("wrapped.when") : t("wrapped.other");
  const choosePeriod = (p: WrapPeriod) => { haptics.tap(); setYear(p); setI(0); setPicking(false); };
  const nums = link ? linkNumbers(link) : null;
  // a question typed by hand has no short name: the question itself
  const topic = q.words?.yes || wordsIdOf(q) ? cap(answerPhrase(t, q, true)) : ownText(q);

  // a year she answered only a part of never reads as a whole one (her note, Dec 26 2026): from when to when, and how many
  // days are counted, on the first card, under the total, and on the picture that is shared without the other cards
  const between = (look: string) => [wrap.days[0], wrap.days[wrap.days.length - 1]].map((d) => format(new Date(`${d.date}T12:00:00`), look, { locale })).join(" – ");
  const counted = t("wrapped.counted", { count: wrap.days.length });
  const base = year.length === 4 ? `${between(locale ? "d MMM" : "MMM d")} · ${counted}` : counted;

  const rows: [string, string][] = [[String(wrap.total), t("wrapped.daysWhat", { count: wrap.total, what: past(true) })]];
  if (wrap.month) rows.push([month, monthWhat]);
  if (wrap.streak) rows.push([String(wrap.streak.n), t("wrapped.rowWhat", { count: wrap.streak.n, what: past(wrap.streak.yes) })]);
  if (wrap.weekday) rows.push([weekday, t("wrapped.weekdayMost")]);

  const body: Record<WrapCard, React.ReactNode> = {
    intro: <><Word title>{title}</Word><p className="s" data-fit={fit(topic)}>{topic}</p><p className="s low">{between(locale ? "d MMMM" : "MMMM d")}<b>{counted}</b></p></>,
    total: <><p className="num"><Count to={wrap.total} on={card === "total"} calm={calm} /></p><h2 data-fit={fit(past(true))}>{t("wrapped.daysWhat", { count: wrap.total, what: past(true) })}</h2><p className="s">{t("wrapped.outOf", { count: wrap.days.length })}</p></>,
    month: wrap.month && <><Word>{month}</Word><h2>{monthWhat}</h2><p className="s" data-fit={fit(past(true))}>{hits(wrap.month.n)}</p></>,
    streak: wrap.streak && <><p className="num"><Count to={wrap.streak.n} on={card === "streak"} calm={calm} /></p><h2 data-fit={fit(past(wrap.streak.yes))}>{t("wrapped.rowWhat", { count: wrap.streak.n, what: past(wrap.streak.yes) })}</h2></>,
    weekday: wrap.weekday && <><Word>{weekday}</Word><h2>{t("wrapped.weekdayMost")}</h2><p className="s" data-fit={fit(past(true))}>{hits(wrap.weekday.n)}</p></>,
    link: link && nums && <><Word>{t("wrapped.kOfN", nums)}</Word><h2 data-fit={linkHead(t, link, trackerLookup(trackers)).length > 95 ? "xs" : "sm"}>{linkHead(t, link, trackerLookup(trackers))}</h2></>,
    note: wrap.note && <><Word>{format(new Date(`${wrap.note.date}T12:00:00`), locale ? "d MMMM" : "MMMM d", { locale })}</Word><p className="s">{t("wrapped.noteThat")}</p><h2 data-fit={fit(wrap.note.text)}>{locale ? `«${wrap.note.text}»` : `“${wrap.note.text}”`}</h2></>,
    end: <><div className="gap" /><Word title>{t("wrapped.mine", { year: name })}</Word><p className="s base">{base}</p><div className="rows">{rows.map(([a, b]) => <div key={a + b}><b>{a}</b><span data-fit={fit(b)}>{b}</span></div>)}</div></>,
  };

  const share = async () => {
    haptics.tap();
    track("world_shared", { from: "wrapped" });
    const c = document.createElement("canvas"); c.width = 1080; c.height = 1920;
    const g = c.getContext("2d")!;
    await document.fonts?.ready;
    const sky = g.createLinearGradient(200, 0, 880, 1920);
    ([["#17155A", 0], ["#3A2FA4", 0.38], ["#6B49CC", 0.68], ["#A76BDD", 0.9], ["#C99BEE", 1]] as const).forEach(([x, k]) => sky.addColorStop(k, x));
    g.fillStyle = sky; g.fillRect(0, 0, 1080, 1920);
    const F = "'MeMap Sans', system-ui, sans-serif";
    // each fact: the number, then its words on as many lines as they need (a long question of her own: smaller letters, never cut)
    const wrapLines = (s: string) => { const out = [""]; for (const w of s.split(" ")) { const next = `${out[out.length - 1]} ${w}`.trim(); if (g.measureText(next).width > 900 && out[out.length - 1]) out.push(w); else out[out.length - 1] = next; } return out; };
    let size = 44, lines: string[][] = [];
    for (; size >= 30; size -= 4) { g.font = `600 ${size}px ${F}`; lines = rows.map(([, b]) => wrapLines(b)); if (lines.every((l) => l.length <= 3)) break; }
    const step = Math.round(size * 1.23), tall = lines.reduce((a, l) => a + 96 + l.length * step, 0), gap = Math.min(64, (980 - tall) / rows.length);
    const block = tall + gap * (rows.length - 1), px = 390 / 1080, oneMonth = year.length > 4;
    // a month: the numbers right under its name, then its calendar
    let y = oneMonth ? 810 : 830 + (950 - block) / 2;
    scene.current?.still(c, 390, 693.3, 1080 / 390, oneMonth ? [(y + block + 40) * px, 1750 * px] : null);
    g.globalAlpha = 1; g.fillStyle = "#fff"; g.textAlign = "center"; g.textBaseline = "alphabetic";
    const head = t("wrapped.mine", { year: name });
    g.font = `800 112px ${F}`; g.font = `800 ${Math.min(112, Math.floor((112 * 940) / g.measureText(head).width))}px ${F}`; g.fillText(head, 540, 690);
    g.font = `700 46px ${F}`; g.font = `700 ${Math.min(46, Math.floor((46 * 960) / g.measureText(base).width))}px ${F}`; g.fillText(base, 540, 764);
    rows.forEach(([a], k) => {
      g.font = `800 92px ${F}`; g.fillText(a, 540, y + 78); y += 96;
      g.font = `600 ${size}px ${F}`; lines[k].forEach((l) => { y += step; g.fillText(l, 540, y - 6); });
      y += gap;
    });
    const im = new Image(); im.src = mark; await im.decode().catch(() => undefined);
    g.font = `700 44px ${F}`; g.textAlign = "left";
    const w = g.measureText(BRAND_WORDS).width, x = 540 - (w + 78) / 2;
    if (im.width) { g.save(); g.beginPath(); g.roundRect?.(x, 1794, 60, 60, 16); g.clip(); g.drawImage(im, x, 1794, 60, 60); g.restore(); }
    g.fillText(BRAND_WORDS, x + 78, 1840);
    try { await shareCard(c.toDataURL("image/png"), `memap-${year}.png`, t("wrapped.shareText", { year: name })); } catch { /* cancelled */ }
  };

  return createPortal(
    <div className="wrapped" role="dialog" aria-modal="true" aria-label={title} data-vaul-no-drag>
      <div ref={stage} className="wrapped-stage" onPointerDown={(e) => { down.current = (e.target as HTMLElement).closest("button") ? null : [e.clientX, e.clientY]; }} onPointerUp={up} onPointerCancel={() => { down.current = null; }}>
        {cards.map((c, k) => <div key={c} className="wrapped-sky" data-on={k === i || undefined} style={{ background: `linear-gradient(168deg,${SKY[c]})` }} />)}
        <canvas ref={canvas} aria-hidden="true" />
        {cards.map((c, k) => <div key={`${year}-${q.id}-${c}`} className="wrapped-card" data-card={c} data-on={k === i || undefined} aria-hidden={k !== i}>{body[c]}</div>)}
        <div className="wrapped-bars" aria-hidden="true">{cards.map((c, k) => <i key={c} data-on={k <= i || undefined} />)}</div>
        {card === "end" ? (
          <div className="wrapped-foot" key="foot">
            <button type="button" data-wrapped-share onClick={share} className="main"><Share2 className="h-5 w-5" strokeWidth={2.4} />{t("wrapped.share")}</button>
            {(questions.length > 1 || periods.years.length + periods.months.length > 1) && (
              <div className="pair">
                {questions.length > 1 && <button type="button" data-wrapped-other onClick={() => { haptics.tap(); setPicking("question"); }}>{t("wrapped.other")}</button>}
                {periods.years.length + periods.months.length > 1 && <button type="button" data-wrapped-when onClick={() => { haptics.tap(); setPicking("period"); }}>{t("wrapped.when")}</button>}
              </div>
            )}
          </div>
        ) : (
          <div className="wrapped-mark"><img src={mark} alt="" />{BRAND_WORDS}</div>
        )}
        {/* reaches a keyboard and a screen reader, which can't swipe */}
        <button type="button" className="sr-only" onClick={() => go(1)}>{t("wrapped.next")}</button>
        {picking && (
          <div className="wrapped-pick" role="listbox" aria-label={pickTitle}>
            <h2>{pickTitle}</h2>
            {picking === "period" && [...new Set([...periods.years, ...periods.months.map((m) => m.slice(0, 4))])].sort().reverse().map((y) => (
              <div key={y} className="when">
                {periods.years.includes(y) ? <button type="button" role="option" className="y" aria-selected={y === year} onClick={() => choosePeriod(y)}>{y}</button> : <p className="y">{y}</p>}
                {periods.months.filter((m) => m.startsWith(y)).map((m) => <button key={m} type="button" role="option" aria-selected={m === year} onClick={() => choosePeriod(m)}>{cap(monthName(m))}</button>)}
              </div>
            ))}
            {picking === "question" && questions.map((x) => (
              <button key={x.q.id} type="button" role="option" aria-selected={x.q.id === q.id} onClick={() => { haptics.tap(); setQid(x.q.id); setI(0); setPicking(false); }}>
                <span>{cardQuestion(x.q)}</span>{x.q.id === q.id && <Check className="h-6 w-6 shrink-0" strokeWidth={3} />}
              </button>
            ))}
          </div>
        )}
        <button type="button" className="wrapped-x" aria-label={t("common.close")} onClick={() => { haptics.tap(); if (picking) setPicking(false); else onClose(); }}><X className="h-7 w-7" strokeWidth={2.4} /></button>
      </div>
    </div>,
    document.body,
  );
};

export default Wrapped;
