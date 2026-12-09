// What "Look around" (src/components/AppTour.tsx) and the first link moment
// (src/components/LinkMoment.tsx) share: finding a place on the page, framing an
// island with its name, and drawing a link from one island to another, dot by dot.
import { useEffect, useState } from "react";

export type Pt = { x: number; y: number };
export const MAP_VIEW = "memap_map_view";

export const wait = (ms: number) => new Promise((r) => window.setTimeout(r, ms));
/** Turns the globe so these islands face her (PlanetGlobe), then waits for it to settle. */
export const focusGlobe = async (ids: string[]) => { window.dispatchEvent(new CustomEvent("memap-globe-focus", { detail: { ids } })); await wait(720); };
export const frames = (n: number) => new Promise<void>((r) => { const go = (k: number) => (k <= 0 ? r() : requestAnimationFrame(() => go(k - 1))); go(n); });
// her last touch anywhere (Dec 9 2026, her phone: she was turning the globe and "Your island grew" jumped in, sudden,
// in a square): the World's own moments never start under her finger, only after a few calm seconds
let lastTouch = 0, fingerDown = false;
if (typeof window !== "undefined") {
  const opt = { capture: true, passive: true } as const;
  const at = () => { lastTouch = Date.now(); };
  window.addEventListener("pointerdown", () => { fingerDown = true; at(); }, opt);
  window.addEventListener("pointerup", () => { fingerDown = false; at(); }, opt);
  window.addEventListener("pointercancel", () => { fingerDown = false; at(); }, opt);
  window.addEventListener("pointermove", () => { if (fingerDown) at(); }, opt);
  window.addEventListener("wheel", at, opt);
}
const CALM_MS = 2500;
/** She touched the screen after this time (or her finger is on it now). */
export const touchedSince = (t: number) => fingerDown || lastTouch > t;
/** A sheet, a card or another moment is open: any dialog but the one inside `own`. */
export const otherDialog = (own?: Element | null) => [...document.querySelectorAll('[role="dialog"]')].some((d) => !own || !own.contains(d));
/** A World moment put off (a sheet opened over it, or she touched the screen while it got ready): it comes back once
 *  the World is clear and calm, and only while she is still on the World (never pulls her back from another tab). */
export const later = (event: string, detail?: unknown): (() => void) =>
  whenClear(() => { if (document.querySelector("[data-isle]")) window.dispatchEvent(new CustomEvent(event, { detail })); }, 900);
/** Starts one of the World's own moments only over a clear page (her phone, Dec 9 2026: a step opened "When to act" on
 *  the World, and "Your island grew" lit a square over the sheet, where the island stood under it): waits while a
 *  sheet, a card or another moment is open, looking twice a second. Returns how to call it off. */
export const whenClear = (go: () => void, delay: number): (() => void) => {
  let id = 0;
  const check = () => { if (otherDialog() || fingerDown || Date.now() - lastTouch < CALM_MS) id = window.setTimeout(check, 500); else go(); };
  id = window.setTimeout(check, delay);
  return () => window.clearTimeout(id);
};
export const findTarget = async (sel: string): Promise<HTMLElement | null> => {
  for (let i = 0; i < 60; i++) {
    const el = document.querySelector<HTMLElement>(sel);
    if (el && el.getBoundingClientRect().width > 0) return el;
    await wait(40);
  }
  return null;
};
export const centre = (el: HTMLElement): Pt => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height * 0.55 }; };
/** an island on the map with its name under it */
export const isleRects = (els: HTMLElement[]): DOMRect[] => els.flatMap((e) => {
  // on the flat map the name is inside the island; on the globe it is next to it
  const lab = e.querySelector<HTMLElement>(".planet-label") ?? e.parentElement?.querySelector<HTMLElement>(":scope > .planet-label") ?? null;
  return lab ? [e.getBoundingClientRect(), lab.getBoundingClientRect()] : [e.getBoundingClientRect()];
});
export const union = (rs: DOMRect[]): DOMRect => {
  const l = Math.min(...rs.map((r) => r.left)), t = Math.min(...rs.map((r) => r.top));
  const rr = Math.max(...rs.map((r) => r.right)), b = Math.max(...rs.map((r) => r.bottom));
  return new DOMRect(l, t, rr - l, b - t);
};
/** Dots along a soft curve from one island to another, clear of both (and of
 *  their names), and the curve's middle for the link sign. */
export const curveDots = (a: Pt, b: Pt, clear = 54) => {
  const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
  const c = { x: (a.x + b.x) / 2 - (dy / len) * len * 0.16, y: (a.y + b.y) / 2 + (dx / len) * len * 0.16 };
  const pt = (u: number) => ({ x: (1 - u) ** 2 * a.x + 2 * (1 - u) * u * c.x + u * u * b.x, y: (1 - u) ** 2 * a.y + 2 * (1 - u) * u * c.y + u * u * b.y });
  const n = Math.max(5, Math.round(len / 17));
  const dots = Array.from({ length: n + 1 }, (_, i) => pt(i / n)).filter((p) => Math.hypot(p.x - a.x, p.y - a.y) > clear && Math.hypot(p.x - b.x, p.y - b.y) > clear);
  return { dots, mid: pt(0.5) };
};

/** reduced motion asked: everything is simply there */
export const still = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
/** a number counting up to `to` */
export const useCount = (to: number, delay: number, step = 280) => {
  const [n, setN] = useState(() => (still() ? to : 0));
  useEffect(() => {
    if (still()) { setN(to); return; }
    setN(0);
    let k = 0;
    let timer = window.setTimeout(function tick() { k += 1; setN(k); if (k < to) timer = window.setTimeout(tick, step); }, delay);
    return () => window.clearTimeout(timer);
  }, [to, delay, step]);
  return n;
};
