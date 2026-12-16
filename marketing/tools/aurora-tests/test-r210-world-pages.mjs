// r210: the World's four parts open as pages of their own (her pick A, Dec 16 2026).
// Checks every part as a full page with "‹ Your world" and the tab bar out of the way (v213); back button, edge swipe,
// Escape, the tab bar back after; a day sheet over the page; taps and up-down scroll at the left edge;
// "Back to the link" from a link's chart. Shots in aurora-tests/work/r210/.
// Run from marketing/tools with the wt-icloud dev server on 8087: node aurora-tests/test-r210-world-pages.mjs
import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";
const D = "aurora-tests/work/r210"; mkdirSync(D, { recursive: true });
const URL = "http://localhost:8087/";
let fails = 0;
const ok = (what, cond, info) => { console.log(`${cond ? "PASS" : "FAIL"} ${what}${cond || info === undefined ? "" : "  " + JSON.stringify(info).slice(0, 400)}`); if (!cond) fails++; };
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
const state = (p) => p.evaluate(() => {
  const pg = document.querySelector("[data-full-page]");
  const r = pg?.getBoundingClientRect();
  const nav = document.querySelector("nav[data-tabbar]")?.getBoundingClientRect();
  const navTop = nav ? document.elementFromPoint(nav.left + nav.width / 2, nav.top + nav.height / 2)?.closest("nav[data-tabbar]") : null;
  const vaul = [...document.querySelectorAll("[data-vaul-drawer]")].filter((d) => d.getBoundingClientRect().height > 0).length;
  return { page: !!pg, x: r ? Math.round(r.left) : null, w: r ? Math.round(r.width) : null, h: r ? Math.round(r.height) : null,
    back: pg?.querySelector("[data-page-back]")?.textContent?.trim() ?? null, title: pg?.querySelector("h2")?.textContent?.trim() ?? null,
    tabBarOnTop: !!navTop, sheets: vaul, cls: document.documentElement.classList.contains("has-full-page") };
});
const tile = async (p, sel) => { await p.click(`[data-world-tiles] [data-tour="${sel}"]`); await wait(p, 700); };
const back = async (p) => { await p.click("[data-page-back]"); await wait(p, 600); };
const touch = async (p, pts) => {
  const c = await p.context().newCDPSession(p);
  await c.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: pts[0][0], y: pts[0][1] }] });
  for (const [x, y] of pts.slice(1)) { await c.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y }] }); await wait(p, 16); }
  await c.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await c.detach();
};

{
  const { ctx, p } = await open();
  const parts = [["calendar", "My days"], ["links-card", "Links"], ["actions", "When to act"], ["helps", "What helps"]];
  for (const [sel, name] of parts) {
    await tile(p, sel);
    const s = await state(p);
    ok(`${name}: a page of its own, whole screen`, s.page && s.x === 0 && s.w === 390 && s.h === 844, s);
    ok(`${name}: "‹ Your world" on top, title ${name}`, s.back === "Your world" && s.title === name, s);
    ok(`${name}: the tab bar steps away, no sheet`, !s.tabBarOnTop && s.sheets === 0 && s.cls, s);
    await p.screenshot({ path: `${D}/${sel}.png` });
    await back(p);
    const a = await state(p);
    ok(`${name}: back goes to the World`, !a.page && !a.cls, a);
  }

  // a day over My days: a sheet on top of the page; a tap at the very left of a Monday works (no strip over it)
  await tile(p, "calendar");
  const cell = await p.evaluate(() => {
    const bs = [...document.querySelectorAll("[data-full-page] button")].filter((x) => /^\d{1,2}$/.test(x.textContent.trim()) && !x.disabled);
    const r = bs.map((x) => ({ x: x.getBoundingClientRect(), t: x.textContent.trim() })).sort((a, c) => a.x.left - c.x.left || a.x.top - c.x.top)[0];
    return r ? { left: r.x.left, top: r.x.top, h: r.x.height, w: r.x.width, t: r.t } : null;
  });
  ok("My days: a day button at the left edge found", !!cell && cell.left < 40, cell);
  if (cell) {
    await p.touchscreen.tap(cell.left + 6, cell.top + cell.h / 2); await wait(p, 900);
    const s = await state(p);
    ok("My days: a tap 6 px into the Monday opens the day, over the page", s.page && s.sheets >= 1, s);
    await p.screenshot({ path: `${D}/day-over-page.png` });
    await p.keyboard.press("Escape"); await wait(p, 700);
    const s2 = await state(p);
    ok("My days: Escape closes the day first, the page stays", s2.page && s2.sheets === 0, s2);
  }

  // up-down scroll starting at the left edge still scrolls (Links: a list longer than the screen)
  await back(p); await tile(p, "links-card");
  const sc = () => p.evaluate(() => [...document.querySelectorAll("[data-full-page] *")].find((x) => x.scrollHeight > x.clientHeight + 20 && getComputedStyle(x).overflowY === "auto")?.scrollTop ?? -1);
  const before = await sc();
  await touch(p, Array.from({ length: 17 }, (_, i) => [10, 640 - i * 20])); await wait(p, 500);
  const after = await sc();
  ok("Links: scrolling up-down from the left edge scrolls", after > before + 40, { before, after });

  // a short edge swipe snaps back, a long one goes back
  await touch(p, [[6, 420], [20, 421], [40, 422], [60, 423]]); await wait(p, 500);
  const s3 = await state(p);
  ok("swipe: a short pull from the edge snaps back", s3.page && s3.x === 0, s3);
  await touch(p, [[6, 420], [30, 421], [80, 422], [140, 423], [200, 424], [260, 425]]); await wait(p, 600);
  const s4 = await state(p);
  ok("swipe: a long pull from the edge goes back to the World", !s4.page, s4);
  // a swipe that starts in the middle does nothing
  await tile(p, "calendar");
  await touch(p, [[200, 420], [240, 421], [300, 422], [370, 423]]); await wait(p, 500);
  ok("swipe: from the middle the page stays", (await state(p)).page);

  // the back button closes it and the tab bar comes back
  await p.click("[data-page-back]"); await wait(p, 700);
  ok("back button: the World again, the tab bar back", !(await state(p)).page && (await state(p)).tabBarOnTop);
  // Escape closes it and the tab bar comes back; while a page is open the bottom of the screen is the page's
  await tile(p, "links-card");
  const bottom = await p.evaluate(() => { const el = document.elementFromPoint(195, innerHeight - 40); return { page: !!el?.closest("[data-full-page]"), nav: !!el?.closest("nav[data-tabbar]"), vis: getComputedStyle(document.querySelector("nav[data-tabbar]")).visibility }; });
  ok("on a page the bottom of the screen is the page, the tab bar is hidden", bottom.page && !bottom.nav && bottom.vis === "hidden", bottom);
  await p.keyboard.press("Escape"); await wait(p, 700);
  const s5 = await state(p);
  ok("Escape: back to the World, the tab bar back", !s5.page && !s5.cls && s5.tabBarOnTop, s5);

  // a link's "See the days": the page says "‹ Back to the link", back returns to Links
  await p.click("[data-tour=tab-patterns]"); await wait(p, 2000);
  const ids = await p.evaluate(async () => (await (await import("/src/lib/storage.ts")).getTrackers()).slice(0, 2).map((t) => t.id));
  await p.evaluate((ids) => window.dispatchEvent(new CustomEvent("memap-link-days", { detail: ids })), ids); await wait(p, 800);
  const s6 = await state(p);
  ok("link chart: \"‹ Back to the link\" on top", s6.page && s6.back === "Back to the link", s6);
  await p.screenshot({ path: `${D}/link-chart.png` });
  await back(p); await wait(p, 300);
  const s7 = await state(p);
  ok("link chart: back opens Links, then \"‹ Your world\"", s7.page && s7.title === "Links" && s7.back === "Your world", s7);
  await ctx.close();
}

// dark and Russian
for (const [theme, lang] of [["aurora", "en"], ["aurora-light", "ru"]]) {
  const { ctx, p } = await open({ theme, lang });
  await tile(p, "calendar");
  const s = await state(p);
  ok(`${theme} ${lang}: My days page, no tab bar`, s.page && s.w === 390 && !s.tabBarOnTop, s);
  await p.screenshot({ path: `${D}/calendar-${theme}-${lang}.png` });
  await ctx.close();
}
ok("no page errors", errs.length === 0, errs);
await b.close();
console.log(fails ? `${fails} FAILED` : "all passed");
process.exit(fails ? 1 : 0);
