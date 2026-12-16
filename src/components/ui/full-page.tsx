/**
 * FullPage — a part of the World as a page of its own (Dec 16 2026, her note on screenshots for comments:
 * My days in a sheet "кажется, как будто это какая-то не основная функция"; she picked the page).
 *
 * The page slides in from the right over the World and fills the screen; the tab bar stays on top of it,
 * so it reads as a place in the app, not a pop-up. "‹ Your world" on top goes back, and so do a swipe
 * from the left edge (the way back known from iPhone apps), Escape, and a tap on the World tab again.
 * Short actions (a day, a note, sharing) stay sheets and open over the page.
 *
 * Same open / onOpenChange as BottomSheet, so a sheet becomes a page by swapping the wrapper.
 */
import * as React from "react";
import { createPortal } from "react-dom";
import { ChevronLeft } from "lucide-react";
import { haptics } from "@/lib/haptics";
import { otherDialog } from "@/lib/spotlight";

interface FullPageProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: React.ReactNode;
  /** the words of the way back, e.g. "Your world" */
  backLabel: string;
  ariaTitle?: string;
}

const SLIDE_MS = 320;
/** how far from the left edge a finger may start the swipe back */
const EDGE = 28;
/** Index.tsx sends it when the tab already open is tapped again */
export const TAB_AGAIN = "memap-tab-again";

export const FullPage = ({ open, onOpenChange, children, backLabel, ariaTitle }: FullPageProps) => {
  const [mounted, setMounted] = React.useState(open);
  const [inView, setInView] = React.useState(false);
  const [drag, setDrag] = React.useState<number | null>(null);
  const boxRef = React.useRef<HTMLDivElement>(null);
  const closeRef = React.useRef(onOpenChange);
  closeRef.current = onOpenChange;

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

  React.useEffect(() => {
    if (!open) return;
    // a day sheet open over the page takes Escape and the tab first; the page waits for its own turn
    const onTop = () => !otherDialog(boxRef.current);
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && onTop()) closeRef.current(false); };
    const onTab = (e: Event) => { if ((e as CustomEvent).detail?.tab === "patterns" && onTop()) { haptics.tap(); closeRef.current(false); } };
    window.addEventListener("keydown", onKey);
    window.addEventListener(TAB_AGAIN, onTab);
    document.documentElement.classList.add("has-full-page");
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(TAB_AGAIN, onTab);
      document.documentElement.classList.remove("has-full-page");
    };
  }, [open]);

  // A swipe from the left edge takes the page back, following the finger. Touch events on the page itself
  // (no strip over the content), so taps and up-down scrolling near the edge work as everywhere else.
  React.useEffect(() => {
    const el = boxRef.current;
    if (!mounted || !el) return;
    let s: { x: number; y: number; t: number; claimed: boolean; dx: number } | null = null;
    const down = (e: TouchEvent) => {
      if (e.touches.length !== 1) { s = null; return; }
      const p = e.touches[0];
      s = p.clientX - el.getBoundingClientRect().left <= EDGE ? { x: p.clientX, y: p.clientY, t: performance.now(), claimed: false, dx: 0 } : null;
    };
    const move = (e: TouchEvent) => {
      if (!s) return;
      const p = e.touches[0];
      const dx = p.clientX - s.x, dy = p.clientY - s.y;
      if (!s.claimed) {
        if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { s = null; return; }
        if (dx > 10) s.claimed = true; else return;
      }
      e.preventDefault();
      s.dx = Math.max(0, dx);
      setDrag(s.dx);
    };
    const up = () => {
      const g = s;
      s = null;
      if (!g || !g.claimed) return;
      const w = el.offsetWidth || window.innerWidth;
      const fast = g.dx / Math.max(1, performance.now() - g.t) > 0.5;
      setDrag(null);
      if (g.dx > w * 0.33 || (fast && g.dx > 40)) { haptics.tap(); closeRef.current(false); }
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
  }, [mounted]);

  const back = () => { haptics.tap(); onOpenChange(false); };

  if (!mounted) return null;
  const x = drag !== null ? `${drag}px` : inView ? "0" : "100%";
  return createPortal(
    <div ref={boxRef} role="dialog" aria-modal="true" aria-label={ariaTitle} data-full-page
      className="full-page bleed-x fixed inset-0 z-[20] flex flex-col bg-background"
      style={{
        transform: `translateX(${x})`,
        transition: drag !== null ? "none" : `transform ${SLIDE_MS}ms cubic-bezier(.32,.72,0,1)`,
        boxShadow: "-18px 0 40px -20px rgba(16,42,56,.35)",
      }}>
      <div className="shrink-0 px-4 pt-safe-plus-2">
        <button type="button" data-page-back onClick={back}
          className="-ml-1.5 flex h-11 items-center gap-0.5 pr-3 text-ms-main font-bold text-[hsl(var(--coin-teal))] active:opacity-60">
          <ChevronLeft className="h-6 w-6" strokeWidth={2.6} />{backLabel}
        </button>
      </div>
      {children}
    </div>,
    document.body,
  );
};
