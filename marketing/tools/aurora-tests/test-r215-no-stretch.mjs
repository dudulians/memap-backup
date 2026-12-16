// r215 (her notes, Dec 16 2026, on the 2.0.3 TestFlight build):
// 1) a list longer than the screen (My days and other pages) could be pulled down past its top on the iPhone,
//    leaving an empty gap as in a browser's pull-to-refresh; screens that fit did not do it;
// 2) My days could be pulled to the side where no part is (before the first part, after the last).
// Chrome on a computer does not draw the iPhone's bounce, so for 1) the check is the setting the iPhone obeys:
// every box that scrolls on Today, World, Notes, the four World pages, an island page and a day sheet says
// "overscroll-behavior: none" on the way it scrolls ("contain" still bounces on iOS). And the lists still scroll.
// For 2) a finger drags on the page and the page must not move past the ends, while a flip between parts still works.
// On an iPhone SE-sized screen (375 x 667), where My days and Links are longer than the screen, as on her phone.
// Run from marketing/tools with the wt-icloud dev server on 8087. Shots in work/r215/.
import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";
const D = "aurora-tests/work/r215"; mkdirSync(D, { recursive: true });
const URL = "http://localhost:8087/";
let fails = 0;
const ok = (what, cond, info) => { console.log(`${cond ? "PASS" : "FAIL"} ${what}${cond || info === undefined ? "" : "  " + JSON.stringify(info).slice(0, 600)}`); if (!cond) fails++; };
const wait = (p, ms) => p.waitForTimeout(ms);
const b = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });
const errs = [];
const ctx = await b.newContext({ viewport: { width: 375, height: 667 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
const p = await ctx.newPage(); p.on("pageerror", (e) => errs.push(e.message));
const cdp = await ctx.newCDPSession(p);
await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets: { top: 20, bottom: 0, left: 0, right: 0 } });
await p.goto(URL); await wait(p, 900);
await p.evaluate(async () => {
  localStorage.clear();
  const set = { memap_ab_onb: "A", memap_ui: "new", memap_links_view: "list", memap_theme: "aurora-light", memap_language: "en", memap_language_chosen: "1",
    memap_tour_seen: "true", memap_tour_completed: "1", memap_first_link_seen: "before", memap_remind_asked: "1",
    memap_examples_seen: JSON.stringify(["link", "month", "rule", "test", "chart", "chart-one"]), memap_tips_seen: JSON.stringify(["any-order"]) };
  for (const [k, v] of Object.entries(set)) localStorage.setItem(k, v);
  const g = await import("/src/lib/demoDataGenerator.ts"), st = await import("/src/lib/storage.ts"), dz = await import("/src/lib/doors.ts");
  localStorage.setItem("memap_discover_seen", JSON.stringify({ tour: dz.daysAgoIso(1) }));
  const r = g.generateDemoData("work-home");
  await st.saveTrackers(r.newTrackers); await st.saveEntries(r.newEntries);
  localStorage.setItem("memap_path_start", dz.daysAgoIso(59));
});
await p.reload(); await wait(p, 2500);

// every box that can scroll right now, and how it treats a pull past its ends
const boxes = () => p.evaluate(() => {
  const out = [];
  const pages = [...document.querySelectorAll("[data-full-page]")];
  const root = pages.length ? pages[pages.length - 1] : document;
  for (const el of root.querySelectorAll("*")) {
    const cs = getComputedStyle(el);
    if (cs.display === "none" || cs.visibility === "hidden") continue;
    const y = /(auto|scroll)/.test(cs.overflowY) && el.scrollHeight > el.clientHeight + 1;
    const x = /(auto|scroll)/.test(cs.overflowX) && el.scrollWidth > el.clientWidth + 1;
    if (!y && !x) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) continue;
    const name = (el.getAttribute("data-full-page") !== null ? "page" : "") || el.getAttribute("role") || el.className.toString().split(" ").slice(0, 3).join(".") || el.tagName;
    out.push({ name, y, x, oy: cs.overscrollBehaviorY, ox: cs.overscrollBehaviorX });
  }
  return out;
});
const noStretch = async (where, mustScroll = true) => {
  const bx = await boxes();
  const bad = bx.filter((b) => (b.y && b.oy !== "none") || (b.x && b.ox !== "none"));
  ok(`${where}: ${bx.length ? `${bx.length} scrolling ${bx.length === 1 ? "box" : "boxes"}, none stretch past the ends` : "fits the screen, nothing to stretch"}`, (bx.length > 0 || !mustScroll) && bad.length === 0, { bad, all: bx.map((b) => b.name) });
};
// a finger: down, moves, (look), up
const finger = async (pts, look) => {
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: pts[0][0], y: pts[0][1] }] });
  for (const [x, y] of pts.slice(1)) { await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y }] }); await wait(p, 16); }
  const seen = look ? await look() : null;
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  return seen;
};
const line = (x0, x1, y0 = 560, y1 = y0 + 8) => Array.from({ length: 10 }, (_, i) => [x0 + ((x1 - x0) * i) / 9, y0 + ((y1 - y0) * i) / 9]);
const pageX = () => p.evaluate(() => {
  const bodies = [...document.querySelectorAll("[data-full-page] [data-page-body]")];
  const t = bodies.length ? getComputedStyle(bodies[bodies.length - 1]).transform : "none";
  return t === "none" ? 0 : Math.round(new DOMMatrix(t).m41);
});
const state = () => p.evaluate(() => {
  const pages = [...document.querySelectorAll("[data-full-page]")];
  const top = pages[pages.length - 1];
  const dots = top ? [...top.querySelectorAll("[data-pager] [role=tab]")] : [];
  return { pages: pages.length, dot: dots.findIndex((d) => d.getAttribute("aria-selected") === "true"), title: dots.find((d) => d.getAttribute("aria-selected") === "true")?.getAttribute("aria-label") ?? null };
});

// the three tabs
await noStretch("Today", false);
await p.screenshot({ path: `${D}/1-today.png` });
await p.click("[data-tour=tab-notes]").catch(() => {}); await wait(p, 1200);
const notes = await boxes();
ok(`Notes: ${notes.length} scrolling boxes, none stretch past the ends`, notes.every((b) => (!b.y || b.oy === "none") && (!b.x || b.ox === "none")), notes);
await p.click("[data-tour=tab-patterns]"); await wait(p, 2200);
const world = await boxes();
ok(`World: ${world.length} scrolling boxes, none stretch past the ends`, world.every((b) => (!b.y || b.oy === "none") && (!b.x || b.ox === "none")), world);

// the four World pages
await p.click(`[data-world-tiles] [data-tour="calendar"]`); await wait(p, 900);
ok("My days opens as a page", (await state()).title === "My days", await state());
await noStretch("My days");
// the page's longest list: where it is and how far it can go
const sc = () => p.evaluate(() => {
  const pages = [...document.querySelectorAll("[data-full-page]")];
  const all = [...pages[pages.length - 1].querySelectorAll("*")].filter((e) => /(auto|scroll)/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 1);
  const el = all.sort((a, b) => (b.scrollHeight - b.clientHeight) - (a.scrollHeight - a.clientHeight))[0];
  return el ? { at: Math.round(el.scrollTop), room: el.scrollHeight - el.clientHeight } : { at: -1, room: 0 };
});
const scrolls = async (where) => {
  const a = await sc();
  await finger(line(190, 190, 560, 200)); await wait(p, 800);
  const m = await sc();
  ok(`${where}: a finger up scrolls the list (${m.at} of ${a.room} px)`, a.room > 20 && m.at >= Math.min(a.room, 150) - 2, { a, m });
  await finger(line(190, 190, 200, 560)); await finger(line(190, 190, 200, 560)); await finger(line(190, 190, 200, 560)); await wait(p, 900);
  const z = await sc();
  ok(`${where}: a finger down brings it back to the top`, z.at <= 2, z);
};
await scrolls("My days");
// a swipe down that starts on the island chips (a row that scrolls sideways) still scrolls the list
await finger(line(190, 190, 560, 200)); await wait(p, 800);
const chips = await p.evaluate(() => { const r = document.querySelector("[data-full-page] [role=tablist][aria-label]")?.getBoundingClientRect(); return r ? { y: Math.round(r.top + r.height / 2), at: [...document.querySelectorAll("[data-full-page] *")].find((e) => /(auto|scroll)/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 1)?.scrollTop } : null; });
await finger(line(190, 190, chips.y, chips.y + 300)); await wait(p, 800);
const after = await sc();
ok("My days: a finger down that starts on the island chips scrolls the list back", chips.at > 50 && after.at <= 2, { chips, after });

// past the first part: the page does not move
let x = await finger(line(160, 330), pageX);
await wait(p, 500);
let s = await state();
ok("My days, finger to the right (nothing before it): the page stays put", x === 0 && s.dot === 0 && s.pages === 1, { x, s });
// a flip still works and follows the finger
x = await finger(line(330, 200), pageX);
ok("My days, finger to the left: the page follows it", x < -60, { x });
await wait(p, 700);
ok("…and Links opens", (await state()).title === "Links", await state());
await noStretch("Links");
await scrolls("Links");
await finger(line(330, 90)); await wait(p, 700);
ok("When to act", (await state()).title === "When to act", await state());
await noStretch("When to act", false);
await finger(line(330, 90)); await wait(p, 700);
ok("What helps", (await state()).title === "What helps", await state());
await noStretch("What helps", false);
// past the last part: the page does not move
x = await finger(line(330, 120), pageX);
await wait(p, 500);
s = await state();
ok("What helps, finger to the left (nothing after it): the page stays put", x === 0 && s.dot === 3, { x, s });
await p.screenshot({ path: `${D}/2-what-helps.png` });
// back the other way still flips
await finger(line(120, 330)); await wait(p, 700);
ok("What helps, finger to the right: back to When to act", (await state()).title === "When to act", await state());
// the edge swipe back still goes back
await finger(line(6, 300)); await wait(p, 700);
ok("a swipe from the left edge: back to the World", (await state()).pages === 0, await state());

// an island as a page, and a day sheet over My days
const id = await p.evaluate(async () => (await (await import("/src/lib/storage.ts")).getTrackers())[0].id);
await p.evaluate((id) => window.dispatchEvent(new CustomEvent("memap-open-thing", { detail: { id } })), id); await wait(p, 1400);
await noStretch("an island");
await p.click("[data-page-back]"); await wait(p, 700);
await p.click(`[data-world-tiles] [data-tour="calendar"]`); await wait(p, 900);
// a filled day in this month's calendar opens its sheet
const day = await p.evaluateHandle(() => [...document.querySelectorAll("[data-full-page] button:not([disabled])")].find((x) => /^\d{1,2}$/.test(x.textContent.trim()) && +x.textContent.trim() >= 3));
if (day.asElement()) { await day.asElement().click(); await wait(p, 1000); }
const sheet = await p.evaluate(() => !!document.querySelector("[data-vaul-drawer]"));
const sb = await p.evaluate(() => [...document.querySelectorAll("[data-vaul-drawer] *")].filter((el) => { const cs = getComputedStyle(el); return (/(auto|scroll)/.test(cs.overflowY) && el.scrollHeight > el.clientHeight + 1) || (/(auto|scroll)/.test(cs.overflowX) && el.scrollWidth > el.clientWidth + 1); }).map((el) => ({ y: el.scrollHeight > el.clientHeight + 1, x: el.scrollWidth > el.clientWidth + 1, oy: getComputedStyle(el).overscrollBehaviorY, ox: getComputedStyle(el).overscrollBehaviorX })));
ok(`a day sheet over My days: ${sb.length} scrolling boxes, none stretch`, sheet && sb.every((b) => (!b.y || b.oy === "none") && (!b.x || b.ox === "none")), sb);
await p.screenshot({ path: `${D}/3-day-sheet.png` });

ok("no page errors", errs.length === 0, errs);
await b.close();
console.log(fails ? `\n${fails} FAIL` : "\nall pass");
process.exit(fails ? 1 : 0);
