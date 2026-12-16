/**
 * FullPage — a part of the World as a page of its own (Dec 16 2026, her note on screenshots for comments:
 * My days in a sheet "кажется, как будто это какая-то не основная функция").
 *
 * The page slides in from the right over the World and fills the screen; the tab bar stays on top of it,
 * so it reads as a place in the app, not a pop-up. "‹ Your world" on top goes back, and so does a swipe
 * from the left edge (the way back she knows from iPhone apps). Sheets stay for short actions.
 *
 * Same open / onOpenChange as BottomSheet, so a sheet becomes a page by swapping the wrapper.
 */
import * as React from "react";
import { createPortal } from "react-dom";
import { ChevronLeft } from "lucide-react";
import { haptics } from "@/lib/haptics";

interface FullPageProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: React.ReactNode;
  /** the words of the way back, e.g. "Your world" */
  backLabel: string;
  ariaTitle?: string;
}

const SLIDE_MS = 320;
const EDGE = 28;

export const FullPage = ({ open, onOpenChange, children, backLabel, ariaTitle }: FullPageProps) => {
  const [mounted, setMounted] = React.useState(open);
  const [inView, setInView] = React.useState(false);
  const [drag, setDrag] = React.useState<number | null>(null);
  const start = React.useRef<{ x: number; y: number; t: number; claimed: boolean } | null>(null);
  const boxRef = React.useRef<HTMLDivElement>(null);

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
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onOpenChange(false); };
    window.addEventListener("keydown", onKey);
    document.documentElement.classList.add("has-full-page");
    return () => { window.removeEventListener("keydown", onKey); document.documentElement.classList.remove("has-full-page"); };
  }, [open, onOpenChange]);

  const back = () => { haptics.tap(); onOpenChange(false); };

  // a swipe from the left edge takes the page back, following the finger
  const onDown = (e: React.PointerEvent) => {
    start.current = { x: e.clientX, y: e.clientY, t: performance.now(), claimed: false };
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
  };
  const onMove = (e: React.PointerEvent) => {
    const s = start.current;
    if (!s) return;
    const dx = e.clientX - s.x, dy = e.clientY - s.y;
    if (!s.claimed) {
      if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) { start.current = null; return; }
      if (dx > 8) s.claimed = true; else return;
    }
    setDrag(Math.max(0, dx));
  };
  const onUp = (e: React.PointerEvent) => {
    const s = start.current;
    start.current = null;
    if (!s || drag === null) { setDrag(null); return; }
    const w = boxRef.current?.offsetWidth ?? window.innerWidth;
    const fast = (e.clientX - s.x) / Math.max(1, performance.now() - s.t) > 0.5;
    if (drag > w * 0.33 || (fast && drag > 40)) { setDrag(null); back(); }
    else setDrag(null);
  };

  if (!mounted) return null;
  const x = drag !== null ? `${drag}px` : inView ? "0" : "100%";
  return createPortal(
    <div ref={boxRef} role="dialog" aria-modal="true" aria-label={ariaTitle} data-full-page
      className="full-page bleed-x fixed inset-0 z-[20] flex flex-col bg-background"
      style={{
        transform: `translateX(${x})`,
        transition: drag !== null ? "none" : `transform ${SLIDE_MS}ms cubic-bezier(.32,.72,0,1)`,
        boxShadow: "-18px 0 40px -20px rgba(16,42,56,.35)",
        // what scrolls ends above the floating tab bar
        paddingBottom: "calc(5.5rem + env(safe-area-inset-bottom, 0px))",
      }}>
      <div className="shrink-0 px-4 pt-safe-plus-2">
        <button type="button" data-page-back onClick={back}
          className="-ml-1.5 flex h-11 items-center gap-0.5 pr-3 text-ms-main font-bold text-[hsl(var(--coin-teal))] active:opacity-60">
          <ChevronLeft className="h-6 w-6" strokeWidth={2.6} />{backLabel}
        </button>
      </div>
      {children}
      <div aria-hidden="true" className="absolute inset-y-0 left-0 z-[6]" style={{ width: EDGE, touchAction: "pan-y" }}
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} />
    </div>,
    document.body,
  );
};
