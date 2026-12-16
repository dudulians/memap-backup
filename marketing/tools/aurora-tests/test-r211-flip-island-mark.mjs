// r211 (her asks, Dec 16 2026): the World's four parts flip like pages (dots + sideways swipe), an island opens as a
// page of its own, and every page says "MeMap tracker" with the app icon top right (screenshots show where they are from).
// Also: the question card's swipe changes the question (moved there from the month), chips and the chart keep their
// own sideways moves, a part opened from an island lies over it and goes back to it.
// Shots in aurora-tests/work/r211/. Run from marketing/tools with the wt-icloud dev server on 8087.
import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";
const D = "aurora-tests/work/r211"; mkdirSync(D, { recursive: true });
const URL = "http://localhost:8087/";
let fails = 0;
const ok = (what, cond, info) => { console.log(`${cond ? "PASS" : "FAIL"} ${what}${cond || info === undefined ? "" : "  " + JSON.stringify(info).slice(0, 500)}`); if (!cond) fails++; };
const wait = (p, ms) => p.waitForTimeout(ms);
const b = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });
const errs = [];
const open = async ({ theme = "aurora-light", lang = "en" } = {}) => {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const p = await ctx.newPage(); p.on("pageerror", (e) => errs.push(e.message));
  await p.goto(URL); await wait(p, 900);
  await p.evaluate(async ({ theme, lang }) => {
    localStorage.clear();
    const set = { memap_ab_onb: "A", memap_ui: "new", memap_links_view: "list", memap_theme: theme, memap_language: lang, memap_language_chosen: "1",
      memap_tour_seen: "true", memap_tour_completed: "1", memap_first_link_seen: "before", memap_remind_asked: "1",
      memap_examples_seen: JSON.stringify(["link", "month", "rule", "test", "chart", "chart-one"]), memap_tips_seen: JSON.stringify(["any-order"]) };
    for (const [k, v] of Object.entries(set)) localStorage.setItem(k, v);
    const g = await import("/src/lib/demoDataGenerator.ts"), st = await import("/src/lib/storage.ts"), dz = await import("/src/lib/doors.ts");
    localStorage.setItem("memap_discover_seen", JSON.stringify({ tour: dz.daysAgoIso(1) }));
    const r = g.generateDemoData("work-home");
    await st.saveTrackers(r.newTrackers); await st.saveEntries(r.newEntries);
    localStorage.setItem("memap_path_start", dz.daysAgoIso(59));
  }, { theme, lang });
  await p.reload(); await wait(p, 2500);
  await p.click("[data-tour=tab-patterns]"); await wait(p, 2200);
  return { ctx, p };
};
const unfit = [];
const state = async (p) => { const r = await state0(p); if (r.fit && !r.fit.ok) unfit.push(r.fit); return r; };
const state0 = (p) => p.evaluate(() => {
  const pages = [...document.querySelectorAll("[data-full-page]")];
  const pg = pages[pages.length - 1];
  const nav = document.querySelector("nav[data-tabbar]")?.getBoundingClientRect();
  const navTop = nav ? !!document.elementFromPoint(nav.left + nav.width / 2, nav.top + nav.height / 2)?.closest("nav[data-tabbar]") : false;
  const brand = pg?.querySelector("[data-brand]");
  const br = brand?.getBoundingClientRect();
  const img = brand?.querySelector("img");
  return { pages: pages.length, title: pg?.querySelector("[data-page-body] h2")?.textContent?.trim() ?? null,
    back: pg?.querySelector("[data-page-back]")?.textContent?.trim() ?? null,
    dot: [...(pg?.querySelectorAll("[data-pager] [role=tab]") ?? [])].findIndex((x) => x.getAttribute("aria-selected") === "true"),
    dots: pg?.querySelectorAll("[data-pager] [role=tab]").length ?? 0,
    brand: brand ? { text: brand.textContent.trim(), right: Math.round(390 - br.right), top: Math.round(br.top), img: !!img && img.complete && img.naturalWidth > 0 } : null,
    w: pg ? Math.round(pg.getBoundingClientRect().width) : null, navTop, cls: document.documentElement.classList.contains("has-full-page"),
    // the top row: the way back, the dots and "MeMap tracker" never overlap, and the mark is never cut
    fit: pg ? (() => { const r = (q) => pg.querySelector(q)?.getBoundingClientRect(); const b = r("[data-page-back]"), d = r("[data-pager]"), m = r("[data-brand]");
      const label = pg.querySelector("[data-page-back] span"); const brandEl = pg.querySelector("[data-brand]");
      const gap1 = d ? d.left - b.right : m.left - b.right, gap2 = d ? m.left - d.right : 99;
      return { ok: gap1 >= 0 && gap2 >= 0 && brandEl.scrollWidth <= brandEl.clientWidth + 1 && m.right <= 390, back: label?.textContent, cut: label ? label.scrollWidth > label.clientWidth + 1 : false, gap1: Math.round(gap1), gap2: Math.round(gap2), right: Math.round(m.right) }; })() : null };
});
const tile = async (p, sel) => { await p.click(`[data-world-tiles] [data-tour="${sel}"]`); await wait(p, 750); };
const touch = async (p, pts) => {
  const c = await p.context().newCDPSession(p);
  await c.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: pts[0][0], y: pts[0][1] }] });
  for (const [x, y] of pts.slice(1)) { await c.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y }] }); await wait(p, 16); }
  await c.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await c.detach();
};
const swipe = (p, x0, x1, y = 560) => touch(p, Array.from({ length: 9 }, (_, i) => [x0 + ((x1 - x0) * i) / 8, y + i]));
const NAMES = ["My days", "Links", "When to act", "What helps"];

{
  const { ctx, p } = await open();
  // the four parts, flipped with a swipe to the left, one after another
  await tile(p, "calendar");
  let s = await state(p);
  ok("My days: dots on top, the first one lit", s.dots === 4 && s.dot === 0 && s.title === "My days", s);
  ok("My days: \"MeMap\" with the app icon top right", s.brand?.text === "MeMap tracker" && s.brand.img && s.brand.right <= 24 && s.brand.top < 80, s.brand);
  await p.screenshot({ path: `${D}/1-my-days.png` });
  // a swipe on the month (not the question card) flips the page now
  const q0 = await p.evaluate(() => document.querySelector("[data-full-page] [aria-expanded] span:not([aria-hidden=true])")?.textContent ?? "");
  for (let i = 1; i < 4; i++) {
    await swipe(p, 330, 90, i === 1 ? 640 : 520); await wait(p, 650);
    s = await state(p);
    ok(`swipe left: ${NAMES[i - 1]} → ${NAMES[i]}`, s.dot === i && s.title === NAMES[i] && s.pages === 1, s);
    await p.screenshot({ path: `${D}/${i + 1}-${NAMES[i].toLowerCase().replace(/ /g, "-")}.png` });
  }
  await swipe(p, 330, 90); await wait(p, 600);
  s = await state(p);
  ok("swipe left on the last page: stays on What helps", s.dot === 3 && s.title === "What helps", s);
  await swipe(p, 90, 330); await wait(p, 650);
  s = await state(p);
  ok("swipe right: What helps → When to act", s.dot === 2 && s.title === "When to act", s);
  // a dot takes you there; a short swipe springs back
  await p.click("[data-full-page] [data-pager] [role=tab]:nth-child(1)"); await wait(p, 650);
  s = await state(p);
  ok("a tap on the first dot: My days", s.dot === 0 && s.title === "My days", s);
  await swipe(p, 200, 150); await wait(p, 500);
  ok("a short swipe springs back", (await state(p)).dot === 0);
  await swipe(p, 90, 330); await wait(p, 500);
  s = await state(p);
  ok("swipe right on the first page: stays (the World is back by the edge or ‹)", s.pages === 1 && s.dot === 0, s);
  // the question card's swipe changes the question, not the page
  const q = () => p.evaluate(() => [...document.querySelectorAll("[data-full-page] [aria-expanded] span span")].find((x) => x.getAttribute("aria-hidden") !== "true")?.textContent ?? "");
  const before = await q();
  const card = await p.evaluate(() => { const r = document.querySelector("[data-full-page] [data-no-pager]")?.getBoundingClientRect(); return r ? { y: r.top + r.height / 2 } : null; });
  await swipe(p, 320, 100, card.y); await wait(p, 600);
  s = await state(p);
  const after = await q();
  ok("a swipe on the question card: the next question, same page", s.dot === 0 && after && after !== before, { before, after, s });
  // a swipe on the chips row scrolls the chips, the page stays
  const chips = await p.evaluate(() => { const row = document.querySelector("[data-full-page] [role=tablist][aria-label]:not([data-pager]).overflow-x-auto"); const r = row?.getBoundingClientRect(); return r ? { y: r.top + r.height / 2, sl: row.scrollLeft } : null; });
  await swipe(p, 330, 120, chips.y); await wait(p, 500);
  const sl = await p.evaluate(() => document.querySelector("[data-full-page] .overflow-x-auto[role=tablist]")?.scrollLeft ?? -1);
  ok("a swipe on the island chips scrolls them, the page stays", (await state(p)).dot === 0 && sl > chips.sl, { sl, was: chips.sl });
  // keyboard arrows (computer)
  await p.keyboard.press("ArrowRight"); await wait(p, 650);
  ok("→ key: Links", (await state(p)).title === "Links");
  await p.keyboard.press("ArrowLeft"); await wait(p, 650);
  await p.click("[data-page-back]"); await wait(p, 600);
  ok("back: the World", (await state(p)).pages === 0);

  // an island as a page; My days from it lies over it and goes back to it
  const id = await p.evaluate(async () => (await (await import("/src/lib/storage.ts")).getTrackers())[0].id);
  await p.evaluate((id) => window.dispatchEvent(new CustomEvent("memap-open-thing", { detail: { id } })), id); await wait(p, 1400);
  s = await state(p);
  const island = s.title;
  ok("island: a page of its own, whole screen, ‹ Your world, MeMap mark", s.pages === 1 && s.w === 390 && s.back === "Your world" && s.dots === 0 && s.brand?.text === "MeMap tracker" && !s.navTop, s);
  await p.screenshot({ path: `${D}/7-island.png` });
  await p.click("[data-full-page] [data-thing-row=days]"); await wait(p, 900);
  s = await state(p);
  ok(`island → My days: over the island, ‹ ${island}`, s.pages === 2 && s.title === "My days" && s.back === island && s.dot === 0 && !s.navTop, s);
  await p.screenshot({ path: `${D}/8-days-from-island.png` });
  await swipe(p, 330, 90); await wait(p, 650);
  ok("flip from there: Links, still ‹ island", (await state(p)).title === "Links" && (await state(p)).back === island);
  // a link's chart inside Links: scrubbing it reads the weeks, the page stays
  await p.evaluate(() => [...document.querySelectorAll("[data-full-page] [data-link-card] button[aria-expanded=false]")][0]?.click()); await wait(p, 900);
  const chart = await p.evaluate(() => { const el = [...document.querySelectorAll("[data-full-page] [data-no-pager]")].find((x) => x.getBoundingClientRect().height > 100); if (!el) return null; el.scrollIntoView({ block: "center" }); const r = el.getBoundingClientRect(); return { y: r.top + r.height / 2, h: r.height }; });
  await wait(p, 400);
  if (chart) { await swipe(p, 320, 80, chart.y); await wait(p, 600); }
  s = await state(p);
  ok("a link's chart in Links: a swipe on it reads it, the page stays", !!chart && s.title === "Links", { chart, s });
  await p.screenshot({ path: `${D}/8b-link-chart.png` });
  await p.click("[data-full-page]:last-of-type [data-page-back]"); await wait(p, 700);
  s = await state(p);
  ok("back: the island again, the tab bar still away", s.pages === 1 && s.title === island && !s.navTop && s.cls, s);
  await p.click("[data-full-page] [data-page-back]"); await wait(p, 700);
  s = await state(p);
  ok("back from the island: the World, the tab bar back, nothing left over", s.pages === 0 && !s.cls && s.navTop, s);
  await ctx.close();
}
// the longest way back: a link's chart ("‹ Back to the link"), and Russian from an island
{
  const { ctx, p } = await open({ lang: "ru" });
  const ids = await p.evaluate(async () => (await (await import("/src/lib/storage.ts")).getTrackers()).slice(0, 2).map((t) => t.id));
  await p.evaluate((ids) => window.dispatchEvent(new CustomEvent("memap-link-days", { detail: ids })), ids); await wait(p, 1600);
  let s = await state(p);
  ok("RU link chart: «‹ Назад к связи» and the mark fit", s.back === "Назад к связи" && s.fit?.ok && !s.fit.cut, s);
  await p.click("[data-page-back]"); await wait(p, 600); await p.click("[data-page-back]"); await wait(p, 600);
  const id = await p.evaluate(async () => (await (await import("/src/lib/storage.ts")).getTrackers()).find((t) => /Mind|mood|настро/i.test(JSON.stringify(t)))?.id ?? (await (await import("/src/lib/storage.ts")).getTrackers())[3].id);
  await p.evaluate((id) => window.dispatchEvent(new CustomEvent("memap-open-thing", { detail: { id } })), id); await wait(p, 1400);
  await p.click("[data-full-page] [data-thing-row=days]"); await wait(p, 900);
  s = await state(p);
  ok(`RU island → Мои дни: «‹ ${s.back}», dots and the mark fit`, s.dots === 4 && s.fit?.ok, s);
  await p.screenshot({ path: `${D}/10-ru-from-island.png` });
  await ctx.close();
}
// dark and Russian: the mark and the dots
for (const [theme, lang, title] of [["aurora", "en", "My days"], ["aurora-light", "ru", "Мои дни"]]) {
  const { ctx, p } = await open({ theme, lang });
  await tile(p, "calendar");
  const s = await state(p);
  ok(`${theme} ${lang}: My days with dots and MeMap`, s.title === title && s.dots === 4 && s.brand?.img, s);
  await p.screenshot({ path: `${D}/9-${theme}-${lang}.png` });
  await ctx.close();
}
ok("the top row fits on every page seen", unfit.length === 0, unfit);
ok("no page errors", errs.length === 0, errs);
await b.close();
console.log(fails ? `${fails} FAILED` : "all passed");
process.exit(fails ? 1 : 0);
