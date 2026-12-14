// iPhone Duo (the folding iPhone, Sept 2026; checked Dec 14 2026). Folded, its status bar, Dynamic Island and camera
// stand in a column down the right edge (84pt in the developer guides), and MeMap, built on the iOS 27 SDK, is drawn under it. Other iPhones
// have no safe area at the sides, so this marks <html class="side-safe"> only where there is one; index.css then keeps
// the app, its sheets and its floating buttons to the side of that column. Folding and unfolding resize the app
// while it is open, and the column comes and goes with it, so this looks again on every resize.

const probe = () => {
  const el = document.createElement("div");
  el.setAttribute("aria-hidden", "true");
  el.style.cssText = "position:fixed;top:0;left:0;width:0;height:0;visibility:hidden;pointer-events:none;"
    + "padding-left:env(safe-area-inset-left,0px);padding-right:env(safe-area-inset-right,0px)";
  document.documentElement.appendChild(el);
  return el;
};

let el: HTMLElement | null = null;
const look = () => {
  if (!el) el = probe();
  const cs = getComputedStyle(el);
  const on = (parseFloat(cs.paddingLeft) || 0) > 0 || (parseFloat(cs.paddingRight) || 0) > 0;
  document.documentElement.classList.toggle("side-safe", on);
};

/** The width the app is laid out in: the screen less the side column on an iPhone Duo, the screen elsewhere. */
export const viewW = () => document.body?.clientWidth || window.innerWidth;

if (typeof window !== "undefined") {
  look();
  window.addEventListener("resize", look);
  window.addEventListener("orientationchange", () => window.setTimeout(look, 60));
}
