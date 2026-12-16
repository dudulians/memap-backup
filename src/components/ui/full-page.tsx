/**
 * FullPage — a part of the World, or an island, as a page of its own (Dec 16 2026, her note on screenshots
 * for comments: My days in a sheet "кажется, как будто это какая-то не основная функция"; she picked the page).
 *
 * The page slides in from the right over the World and fills the screen; the tab bar stays on top of it,
 * so it reads as a place in the app, not a pop-up. "‹ Your world" on top goes back, and so do a swipe
 * from the left edge (the way back known from iPhone apps), Escape, and a tap on the World tab again.
 * Short actions (a day, a note, sharing) stay sheets and open over the page.
 *
 * With `pager` the page is one of several (My days · Links · When to act · What helps, her ask the same day):
 * dots on top, and a sideways swipe anywhere on the page flips to the next or the previous one.
 * "MeMap tracker" with the app icon sits top right, so a screenshot says how to find the app (her ask the same day).
 *
 * Same open / onOpenChange as BottomSheet, so a sheet becomes a page by swapping the wrapper.
 */
import * as React from "react";
import { createPortal } from "react-dom";
import { ChevronLeft } from "lucide-react";
import { haptics } from "@/lib/haptics";
import { otherDialog } from "@/lib/spotlight";
import mark from "@/assets/memap-mark.webp";

export interface Pager {
  index: number;
  count: number;
  /** each page's name, for the dots */
  labels: string[];
  onPage: (index: number) => void;
}

interface FullPageProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: React.ReactNode;
  /** the words of the way back, e.g. "Your world" */
  backLabel: string;
  ariaTitle?: string;
  pager?: Pager;
  /** a page opened from another page lies over it */
  layer?: number;
}

const SLIDE_MS = 320;
const FLIP_MS = 170;
/** how far from the left edge a finger may start the swipe back */
const EDGE = 28;
/** Index.tsx sends it when the tab already open is tapped again */
export const TAB_AGAIN = "memap-tab-again";

// pages can lie one over another (a part opened from an island): the tab bar stays on top while any is open
let openPages = 0;
const countOpen = (d: 1 | -1) => {
  openPages = Math.max(0, openPages + d);
  document.documentElement.classList.toggle("has-full-page", openPages > 0);
};

/** a touch that starts on something that moves sideways itself (a row of chips, a chart) is not a page flip */
const sideways = (from: EventTarget | null, page: HTMLElement) => {
  for (let n = from as HTMLElement | null; n && n !== page; n = n.parentElement) {
    if (n.hasAttribute("data-no-pager")) return true;
    const ox = getComputedStyle(n).overflowX;
    if ((ox === "auto" || ox === "scroll") && n.scrollWidth > n.clientWidth + 2) return true;
  }
  return false;
};

export const FullPage = ({ open, onOpenChange, children, backLabel, ariaTitle, pager, layer = 20 }: FullPageProps) => {
  const [mounted, setMounted] = React.useState(open);
  const [inView, setInView] = React.useState(false);
  const [drag, setDrag] = React.useState<number | null>(null);
  // the page's content while flipping: where it is, faded or not, moving smoothly or following the finger
  const [body, setBody] = React.useState({ x: 0, fade: false, anim: false });
  const boxRef = React.useRef<HTMLDivElement>(null);
  const closeRef = React.useRef(onOpenChange);
  closeRef.current = onOpenChange;
  const pagerRef = React.useRef(pager);
  pagerRef.current = pager;
  const flipping = React.useRef(false);
  // while it slides away, the page keeps what it showed (the parent has already let go of it)
  const shown = React.useRef({ children, backLabel, ariaTitle, pager });
  if (open) shown.current = { children, backLabel, ariaTitle, pager };
  const view = shown.current;

  React.useEffect(() => {
    if (open) {
      setMounted(true);
      const id = requestAnimationFrame(() => requestAnimationFrame(() => setInView(true)));
      return () => cancelAnimationFrame(id);
    }
    setInView(false);
    const id = window.setTimeout(() => setMounted(false), SLIDE_MS);
    return () => window.clearTimeout(id);
  }, [open]);

  /** to another page of the pager: the content leaves to one side, the next one comes from the other */
  const flip = React.useCallback((to: number) => {
    const pg = pagerRef.current;
    if (!pg || flipping.current) return;
    if (to < 0 || to >= pg.count || to === pg.index) { setBody({ x: 0, fade: false, anim: true }); return; }
    const dir = to > pg.index ? 1 : -1;
    const w = boxRef.current?.offsetWidth || window.innerWidth;
    flipping.current = true;
    haptics.tap();
    setBody({ x: -dir * w * 0.45, fade: true, anim: true });
    window.setTimeout(() => {
      pagerRef.current?.onPage(to);
      setBody({ x: dir * w * 0.45, fade: true, anim: false });
      requestAnimationFrame(() => requestAnimationFrame(() => { setBody({ x: 0, fade: false, anim: true }); flipping.current = false; }));
    }, FLIP_MS);
  }, []);

  React.useEffect(() => {
    if (!open) return;
    // a day sheet (or another page) over this one takes Escape and the tab first; this page waits for its turn
    const onTop = () => !otherDialog(boxRef.current);
    const onKey = (e: KeyboardEvent) => {
      if (!onTop()) return;
      if (e.key === "Escape") closeRef.current(false);
      const pg = pagerRef.current;
      if (pg && (e.key === "ArrowRight" || e.key === "ArrowLeft") && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) flip(pg.index + (e.key === "ArrowRight" ? 1 : -1));
    };
    const onTab = (e: Event) => { if ((e as CustomEvent).detail?.tab === "patterns" && onTop()) { haptics.tap(); closeRef.current(false); } };
    window.addEventListener("keydown", onKey);
    window.addEventListener(TAB_AGAIN, onTab);
    countOpen(1);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(TAB_AGAIN, onTab);
      countOpen(-1);
    };
  }, [open, flip]);

  // A swipe from the left edge takes the page back, following the finger; with a pager, a sideways swipe
  // anywhere else flips the page. Touch events on the page itself (no strip over the content), so taps and
  // up-down scrolling work as everywhere else; a swipe something inside already took is left to it.
  React.useEffect(() => {
    const el = boxRef.current;
    if (!mounted || !el) return;
    let s: { x: number; y: number; t: number; mode: "back" | "page"; claimed: boolean; dx: number } | null = null;
    const down = (e: TouchEvent) => {
      s = null;
      if (e.touches.length !== 1 || flipping.current) return;
      const p = e.touches[0];
      const left = p.clientX - el.getBoundingClientRect().left;
      const mode = left <= EDGE ? "back" : pagerRef.current && !sideways(e.target, el) ? "page" : null;
      if (mode) s = { x: p.clientX, y: p.clientY, t: performance.now(), mode, claimed: false, dx: 0 };
    };
    const move = (e: TouchEvent) => {
      if (!s) return;
      if (!s.claimed && e.defaultPrevented) { s = null; return; }
      const p = e.touches[0];
      const dx = p.clientX - s.x, dy = p.clientY - s.y;
      if (!s.claimed) {
        if (Math.abs(dy) > 10 && Math.abs(dy) >= Math.abs(dx)) { s = null; return; }
        if (s.mode === "back" ? dx > 10 : Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.4) s.claimed = true; else return;
      }
      e.preventDefault();
      if (s.mode === "back") { s.dx = Math.max(0, dx); setDrag(s.dx); return; }
      const pg = pagerRef.current;
      const end = !pg || (pg.index === 0 && dx > 0) || (pg.index === pg.count - 1 && dx < 0);
      s.dx = dx;
      setBody({ x: end ? dx * 0.25 : dx, fade: false, anim: false });
    };
    const up = () => {
      const g = s;
      s = null;
      if (!g || !g.claimed) return;
      const w = el.offsetWidth || window.innerWidth;
      const fast = Math.abs(g.dx) / Math.max(1, performance.now() - g.t) > 0.5;
      const far = Math.abs(g.dx) > w * (g.mode === "back" ? 0.33 : 0.22) || (fast && Math.abs(g.dx) > 40);
      if (g.mode === "back") {
        setDrag(null);
        if (far) { haptics.tap(); closeRef.current(false); }
        return;
      }
      const pg = pagerRef.current;
      if (far && pg) flip(pg.index + (g.dx < 0 ? 1 : -1));
      else setBody({ x: 0, fade: false, anim: true });
    };
    el.addEventListener("touchstart", down, { passive: true });
    el.addEventListener("touchmove", move, { passive: false });
    el.addEventListener("touchend", up);
    el.addEventListener("touchcancel", up);
    return () => {
      el.removeEventListener("touchstart", down);
      el.removeEventListener("touchmove", move);
      el.removeEventListener("touchend", up);
      el.removeEventListener("touchcancel", up);
    };
  }, [mounted, flip]);

  const back = () => { haptics.tap(); onOpenChange(false); };

  if (!mounted) return null;
  const x = drag !== null ? `${drag}px` : inView ? "0" : "100%";
  return createPortal(
    <div ref={boxRef} role="dialog" aria-modal="true" aria-label={view.ariaTitle} data-full-page
      className="full-page bleed-x fixed inset-0 flex flex-col overflow-hidden bg-background"
      style={{
        zIndex: layer,
        transform: `translateX(${x})`,
        transition: drag !== null ? "none" : `transform ${SLIDE_MS}ms cubic-bezier(.32,.72,0,1)`,
        boxShadow: "-18px 0 40px -20px rgba(16,42,56,.35)",
        // sideways moves are the page's own (back, flip); up and down scroll as usual
        touchAction: "pan-y",
      }}>
      <div className="grid shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-2 px-4 pt-safe-plus-2">
        <button type="button" data-page-back onClick={back}
          className="-ml-1.5 flex h-11 min-w-0 items-center gap-0.5 justify-self-start pr-2 text-ms-main font-bold text-[hsl(var(--coin-teal))] active:opacity-60">
          <ChevronLeft className="h-6 w-6 shrink-0" strokeWidth={2.6} /><span className="truncate">{view.backLabel}</span>
        </button>
        {view.pager ? (
          <div data-pager className="flex items-center" role="tablist">
            {view.pager.labels.map((label, i) => (
              <button key={label} type="button" role="tab" aria-label={label} aria-selected={i === view.pager?.index}
                onClick={() => flip(i)} className="flex h-11 w-[18px] items-center justify-center">
                <span className={`block h-[7px] rounded-full transition-all duration-200 ${i === view.pager?.index ? "w-[16px] bg-[hsl(var(--coin-teal))]" : "w-[7px] bg-foreground/20"}`} />
              </button>
            ))}
          </div>
        ) : <span />}
        {/* where the screenshot is from, in the words that find it: "MeMap" alone is not found in the App Store, "MeMap
            tracker" is first in the US, UK, CA, AU, UAE and IN (checked Dec 14 2026); the same in every language */}
        <span data-brand className="flex items-center gap-1.5 justify-self-end whitespace-nowrap text-ms-small font-bold tracking-tight text-muted-foreground">
          <img src={mark} alt="" width={20} height={20} className="h-5 w-5 shrink-0 rounded-[6px]" />MeMap tracker
        </span>
      </div>
      <div data-page-body className="flex min-h-0 flex-1 flex-col"
        style={{
          transform: body.x ? `translateX(${body.x}px)` : undefined,
          opacity: body.fade ? 0 : 1,
          transition: body.anim ? `transform ${FLIP_MS + 60}ms cubic-bezier(.32,.72,0,1), opacity ${FLIP_MS}ms ease` : "none",
        }}>
        {view.children}
      </div>
    </div>,
    document.body,
  );
};
