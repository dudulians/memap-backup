// r213 (her asks, Dec 16 2026): "MeMap tracker" with the app icon on every screen, so any screenshot says how to
// find the app: Today, World and Notes in the middle of the header, pages top right (v214: Today's day line is said to
// VoiceOver only, the day shows in the week strip's ball, her note); and the
// tab bar steps away while a page is open, coming back with the way back.
// Checks the mark is there, centred, whole, clear of the status bar and of everything beside it (flame, day line,
// Night, You), EN and RU, light and dark, with an iPhone's safe areas; the tab bar on pages. Shots in work/r213/.
// Run from marketing/tools with the wt-icloud dev server on 8087.
import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";
const D = "aurora-tests/work/r213"; mkdirSync(D, { recursive: true });
const URL = "http://localhost:8087/";
let fails = 0;
const ok = (what, cond, info) => { console.log(`${cond ? "PASS" : "FAIL"} ${what}${cond || info === undefined ? "" : "  " + JSON.stringify(info).slice(0, 500)}`); if (!cond) fails++; };
const wait = (p, ms) => p.waitForTimeout(ms);
const b = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });
const errs = [];
const open = async ({ theme = "aurora-light", lang = "en" } = {}) => {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const p = await ctx.newPage(); p.on("pageerror", (e) => errs.push(e.message));
  // an iPhone 16 Pro's status bar and home bar, so the header sits where it does on the phone
  await (await ctx.newCDPSession(p)).send("Emulation.setSafeAreaInsetsOverride", { insets: { top: 62, bottom: 34, left: 0, right: 0 } });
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

const head = (p) => p.evaluate(() => {
  const box = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom }; };
  const h1 = document.querySelector("header [data-head-brand]");
  const m = h1?.querySelector("[data-brand]"), img = m?.querySelector("img");
  const mark = box(m);
  const over = (a, b) => a && b && a.l < b.r - 0.5 && b.l < a.r - 0.5 && a.t < b.b - 0.5 && b.t < a.b - 0.5;
  // everything else in the header row: the flame, the day line, Night, You
  const near = [...document.querySelectorAll("header button, #memap-header-start > *, #memap-header-center [data-strip-day-line]")].filter((el) => !h1.contains(el) && el.getBoundingClientRect().width > 2);
  const others = { day: box(document.querySelector("#memap-header-center [data-strip-day-line]")), you: box(document.querySelector("header [data-coachmark=settings-button]")) };
  const hits = near.filter((el) => over(mark, box(el))).map((el) => el.getAttribute("aria-label") || el.textContent.trim().slice(0, 20));
  const cs = m ? getComputedStyle(h1) : null;
  return { text: m?.textContent.trim(), icon: !!img && img.complete && img.naturalWidth > 0, mid: mark ? Math.round((mark.l + mark.r) / 2) : null,
    top: mark ? Math.round(mark.t) : null, bottom: mark ? Math.round(mark.b) : null, cut: m ? m.scrollWidth > m.clientWidth + 1 : null, opacity: cs ? +cs.opacity : null,
    hits, near: near.length, mid_y: mark ? Math.round((mark.t + mark.b) / 2) : null, you_y: others.you ? Math.round((others.you.t + others.you.b) / 2) : null,
    dayShown: (() => { const d = document.querySelector("#memap-header-center [data-strip-day-line]"); return d ? d.getBoundingClientRect().width > 2 : false; })(),
    todayBall: !!document.querySelector("header [data-strip-cell][aria-current]") || !!document.querySelector("header button[aria-label*='December 16'], header button[aria-label*='16 декабря']"), dayTop: others.day ? Math.round(others.day.t) : null, dayText: document.querySelector("#memap-header-center [data-strip-day-line]")?.textContent ?? null,
    you: others.you ? Math.round(others.you.t) : null };
});
const fine = (h, safeTop = 62) => h.text === "MeMap tracker" && h.icon && Math.abs(h.mid - 195) <= 2 && !h.cut && h.opacity === 1 && h.hits.length === 0 && h.top >= safeTop - 1;
for (const [theme, lang, tag] of [["aurora-light", "en", "light EN"], ["aurora", "en", "dark EN"], ["aurora-light", "ru", "light RU"]]) {
  const { ctx, p } = await open({ theme, lang });
  let h = await head(p);
  ok(`${tag} World: "MeMap tracker" in the middle of the header, clear of Night and You`, fine(h) && Math.abs(h.mid_y - h.you_y) <= 4, h);
  await p.screenshot({ path: `${D}/${tag.replace(" ", "-")}-world.png` });
  await p.click("[data-tour=tab-cards]"); await wait(p, 1800);
  h = await head(p);
  ok(`${tag} Today: the mark in the middle, in line with the flame and the buttons; «${h.dayText}» said, not written`, fine(h) && Math.abs(h.mid_y - h.you_y) <= 4 && h.dayText && !h.dayShown && h.todayBall, h);
  await p.screenshot({ path: `${D}/${tag.replace(" ", "-")}-today.png` });
  await p.evaluate(() => document.querySelector("main")?.scrollBy(0, 900)); await wait(p, 900);
  h = await head(p);
  ok(`${tag} Today scrolled: the mark stays, «${h.dayText}» said, not written`, fine(h) && !h.dayShown && /\d/.test(h.dayText) && !new RegExp(`\\b${new Date().getDate()}\\b`).test(h.dayText), h);
  await p.click("[data-tour=tab-notes]"); await wait(p, 1500);
  h = await head(p);
  ok(`${tag} Notes: the mark in the middle`, fine(h), h);
  await p.screenshot({ path: `${D}/${tag.replace(" ", "-")}-notes.png` });
  // a page: the mark top right, the tab bar away, the list runs to the bottom; back brings the tab bar
  await p.click("[data-tour=tab-patterns]"); await wait(p, 1800);
  await p.click('[data-world-tiles] [data-tour="links-card"]'); await wait(p, 900);
  const pg = await p.evaluate(() => {
    const pg = document.querySelector("[data-full-page]"), nav = document.querySelector("nav[data-tabbar]");
    const sc = pg?.querySelector("[data-page-body] > .overflow-y-auto"); const el = document.elementFromPoint(195, innerHeight - 50);
    return { mark: pg?.querySelector("[data-brand]")?.textContent.trim(), navVis: getComputedStyle(nav).visibility, bottomIsPage: !!el?.closest("[data-full-page]"),
      pad: sc ? Math.round(parseFloat(getComputedStyle(sc).paddingBottom)) : null, reach: sc ? Math.round(sc.getBoundingClientRect().bottom) : null, vh: innerHeight };
  });
  ok(`${tag} Links page: the mark top right, no tab bar, the list reaches the bottom`, pg.mark === "MeMap tracker" && pg.navVis === "hidden" && pg.bottomIsPage && pg.reach >= pg.vh - 1 && pg.pad <= 24 + 34 + 1, pg);
  await p.screenshot({ path: `${D}/${tag.replace(" ", "-")}-links-page.png` });
  await p.click("[data-page-back]"); await wait(p, 800);
  const back = await p.evaluate(() => { const nav = document.querySelector("nav[data-tabbar]"); const r = nav.getBoundingClientRect(); return { vis: getComputedStyle(nav).visibility, op: getComputedStyle(nav).opacity, onScreen: r.bottom <= innerHeight + 1 && r.top < innerHeight }; });
  ok(`${tag} back: the tab bar comes back`, back.vis === "visible" && back.op === "1" && back.onScreen, back);
  await ctx.close();
}
ok("no page errors", errs.length === 0, errs);
console.log(fails ? `${fails} FAILED` : "all passed");
await b.close();
