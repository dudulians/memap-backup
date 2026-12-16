// r217 (her notes on the 2.0.3 TestFlight build, Dec 16 2026):
// 1. "On the first visit to the steps the card that opens on a step sometimes doesn't move up to fit; later taps do."
//    Cause: for the first 2.5 s after Today opened, a settling pass brought her step back to the middle and pulled the
//    card she had just opened back under the tabs. Checked here: a cold start (CPU 2x slower), a tap on the lowest step
//    above the tabs within the first second, the card whole between the header and the tabs once everything settled;
//    then a later tap too. iPhone 16 Pro and iPhone SE sizes, a new user (day 3) and one with 60 days.
// 2. "The app lags a little, most of all at the very start." Fixed in the code the start runs (startup profile):
//    the question-title lookup done once per title, dates written with formatters made once, the whole app no longer
//    drawn twice (an unread header height), the path not drawn twice (its width), the analytics counts after the first
//    screen, the session recorder out of Mixpanel, the old screens and the charts library out of the first file.
//    Checked here: the faster lookup and date words give exactly what the old ones gave; with --build, the first
//    file's size and what is no longer in it, and a cold start timed (4x slower CPU), printed.
// Run from marketing/tools with the wt-icloud dev server on 8087: node aurora-tests/test-r217-first-tap-fast-start.mjs [--build]
import { chromium } from "playwright-core";
import { execSync } from "node:child_process";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
const D = "aurora-tests/work/r217"; fs.mkdirSync(D, { recursive: true });
const ROOT = path.resolve("../..");
const URL = "http://localhost:8087/";
let fails = 0;
const ok = (what, cond, info) => { console.log(`${cond ? "PASS" : "FAIL"} ${what}${cond || info === undefined ? "" : "  " + JSON.stringify(info).slice(0, 600)}`); if (!cond) fails++; };
const wait = (p, ms) => p.waitForTimeout(ms);
const b = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });
const errs = [];

// --- 1. a step's card on the first visit -------------------------------------------------------------------------
const seed = async (p, who) => p.evaluate(async (who) => {
  localStorage.clear();
  const set = { memap_ab_onb: "A", memap_ui: "new", memap_theme: "aurora-light", memap_language: "en", memap_language_chosen: "1",
    memap_tour_seen: "true", memap_tour_completed: "1", memap_first_link_seen: "before", memap_remind_asked: "1",
    memap_examples_seen: JSON.stringify(["link", "month", "rule", "test", "chart", "chart-one"]), memap_tips_seen: JSON.stringify(["any-order"]) };
  for (const [k, v] of Object.entries(set)) localStorage.setItem(k, v);
  const g = await import("/src/lib/demoDataGenerator.ts"), st = await import("/src/lib/storage.ts"), dz = await import("/src/lib/doors.ts");
  localStorage.setItem("memap_discover_seen", JSON.stringify({ tour: dz.daysAgoIso(1) }));
  const r = g.generateDemoData("work-home");
  await st.saveTrackers(r.newTrackers);
  const back = who === "new" ? 2 : 59;
  await st.saveEntries(r.newEntries.filter((e) => e.date >= dz.daysAgoIso(back) && e.date < dz.daysAgoIso(0)));
  localStorage.setItem("memap_path_start", dz.daysAgoIso(back));
}, who);
// where the open card is, and the room it must fit in (as EveningPath's place() counts it)
const cardFit = (p) => p.evaluate(() => {
  const main = document.querySelector("main"), mr = main.getBoundingClientRect();
  const card = document.querySelector(".path-bubble")?.parentElement?.getBoundingClientRect();
  const roomTop = Math.max(mr.top + 32, ...[...document.querySelectorAll("[data-top-card]")].map((el) => el.getBoundingClientRect().bottom + 10));
  const roomBottom = mr.bottom - Math.max((parseFloat(getComputedStyle(main).scrollPaddingBottom) || 0) + 14, 124);
  const nav = document.querySelector("nav[data-tabbar]")?.getBoundingClientRect();
  return card ? { top: Math.round(card.top), bottom: Math.round(card.bottom), roomTop: Math.round(roomTop), roomBottom: Math.round(roomBottom), tabs: nav ? Math.round(nav.top) : null, fits: card.top >= roomTop - 2 && card.bottom <= roomBottom + 2 } : null;
});
// the lowest step light on screen that sits above the tabs and below the upper third: its card must come up
const lowStop = (p, skip = null, from = 0.4) => p.evaluate(([skip, from]) => {
  const nav = document.querySelector("nav[data-tabbar]").getBoundingClientRect();
  const all = [...document.querySelectorAll("[data-path-stop]")].map((el) => ({ i: el.dataset.pathStop, r: el.getBoundingClientRect(), label: el.getAttribute("aria-label") }))
    .filter((s) => s.i !== skip && s.r.bottom < nav.top - 4 && s.r.top > innerHeight * from);
  all.sort((a, b) => b.r.top - a.r.top);
  return all[0] ? { i: all[0].i, x: all[0].r.left + all[0].r.width / 2, y: all[0].r.top + all[0].r.height / 2, label: all[0].label } : null;
}, [skip, from]);
for (const [name, w, h, top, bottom] of [["iPhone 16 Pro", 402, 874, 62, 34], ["iPhone SE", 375, 667, 20, 0]]) {
  for (const who of ["new", "demo"]) {
    for (const after of [150, 900]) {
      const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
      const p = await ctx.newPage(); p.on("pageerror", (e) => errs.push(e.message));
      const cdp = await ctx.newCDPSession(p);
      await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets: { top, bottom, left: 0, right: 0 } });
      await p.goto(URL); await wait(p, 900);
      await seed(p, who);
      await cdp.send("Emulation.setCPUThrottlingRate", { rate: 2 });
      await p.reload();
      await p.waitForSelector("[data-path-stop]", { timeout: 60000 });
      await wait(p, after);
      const s = await lowStop(p);
      if (!s) { ok(`${name}, ${who === "new" ? "day 3" : "60 days"}: a step low on the screen to tap`, false); await ctx.close(); continue; }
      await p.touchscreen.tap(s.x, s.y);
      // past the first moments' settling (2.5 s) and the card's own second look
      await wait(p, 2800);
      const f = await cardFit(p);
      ok(`${name}, ${who === "new" ? "day 3" : "60 days"}, first visit, tapped ${after} ms after the steps showed («${s.label}»): its card whole above the tabs`, !!f?.fits, f);
      if (after === 150) await p.screenshot({ path: `${D}/${name.replace(/ /g, "-")}-${who}-first-tap.png` });
      // a later tap: close it, then another low step
      if (after === 900) {
        // its light again where it stands now (the card's lift moved the page), which closes the card
        const at = await (await p.$(`[data-path-stop="${s.i}"]`)).boundingBox();
        await p.touchscreen.tap(at.x + at.width / 2, at.y + at.height / 2); await wait(p, 500);
        ok(`${name}, ${who === "new" ? "day 3" : "60 days"}: a tap on its light again closes the card`, !(await p.$(".path-bubble")));
        // she scrolls by hand until the next light stands just above the tabs, then taps it (the most its card must come up)
        const next = String(Number(s.i) + 1);
        await p.evaluate((next) => {
          const main = document.querySelector("main"), nav = document.querySelector("nav[data-tabbar]").getBoundingClientRect();
          const r = document.querySelector(`[data-path-stop="${next}"]`)?.getBoundingClientRect();
          if (r) main.scrollBy(0, r.bottom - (nav.top - 12));
        }, next);
        await wait(p, 500);
        const s2 = await lowStop(p, s.i, 0.3);
        ok(`${name}, ${who === "new" ? "day 3" : "60 days"}: another step low on the screen to tap`, !!s2);
        if (s2) {
          await p.touchscreen.tap(s2.x, s2.y); await wait(p, 1200);
          const f2 = await cardFit(p);
          ok(`${name}, ${who === "new" ? "day 3" : "60 days"}, a later tap («${s2.label}»): its card whole above the tabs`, !!f2?.fits, f2);
        }
      }
      await ctx.close();
    }
  }
}

// --- 2. the faster lookups give the same answers ---------------------------------------------------------------------
{
  // the lookup as it was (v214), served by the dev server beside the new one
  const old = execSync("git show one-system/v214:src/lib/relatedQuestions.ts", { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 26 })
    .replace('from "./bodyTemplates"', 'from "/src/lib/bodyTemplates.ts"').replace('from "./lifeStreams"', 'from "/src/lib/lifeStreams.ts"');
  fs.writeFileSync(`${D}/old-relatedQuestions.ts`, old);
  const ctx = await b.newContext(); const p = await ctx.newPage(); p.on("pageerror", (e) => errs.push(e.message));
  await p.goto(URL); await wait(p, 900);
  const oldUrl = "/@fs/" + path.resolve(D, "old-relatedQuestions.ts").replace(/\\/g, "/");
  const r = await p.evaluate(async (oldUrl) => {
    const now = await import("/src/lib/relatedQuestions.ts"), was = await import(oldUrl), ls = await import("/src/lib/lifeStreams.ts");
    const titles = new Set();
    for (const s of ls.LIFE_STREAMS) for (const t of s.templates) for (const x of [t.title, t.titleRu, t.legacy?.title, t.legacy?.titleRu]) if (x) { titles.add(x); titles.add(` ${x.toUpperCase()} `); titles.add(`${x} today`); titles.add(`Did I ${x.toLowerCase()}?`); }
    // her own kinds of titles, typed
    for (const x of ["Звонила маме", "Поругались с мужем", "Болела голова", "Spent time outside", "Had a migraine", "Coffee after 4pm", "Завтрак был полезным", "", "   ", "Ходила в зал", "Slept badly", "Пила воду", "Cried", "Плакала", "Work stress", "Partner was kind"]) titles.add(x);
    const diff = [];
    let n = 0;
    for (const t of titles) { n++; const a = was.matchTemplateIdByTitle(t), b2 = now.matchTemplateIdByTitle(t); if (a !== b2) diff.push({ t, was: a, now: b2 }); }
    // asked twice: the remembered answer is the same
    for (const t of titles) if (now.matchTemplateIdByTitle(t) !== was.matchTemplateIdByTitle(t)) diff.push({ t, second: true });
    return { n, diff: diff.slice(0, 8), diffs: diff.length };
  }, oldUrl);
  ok(`the question-title lookup gives the old answers for all ${r.n} titles (template titles in both languages, old titles, changed case and spaces, typed ones)`, r.diffs === 0, r);
  const d = await p.evaluate(async () => {
    const { formatDate } = await import("/src/lib/dateFormat.ts");
    const dates = [new Date("2026-12-16T00:00:00"), new Date("2026-01-01T12:00:00"), new Date(2024, 0, 1), new Date(2026, 1, 28, 23, 59), new Date("2027-07-04T09:30:00"), new Date(NaN)];
    const locs = ["en-US", "ru-RU", "en-GB", "en", "ru", undefined];
    const opts = [{ weekday: "long" }, { weekday: "short" }, { weekday: "narrow" }, { weekday: "long", day: "numeric", month: "long" }, { weekday: "short", day: "numeric", month: "short" },
      { day: "numeric", month: "long" }, { day: "numeric", month: "short" }, { month: "short", day: "numeric" }, { month: "long", day: "numeric" }, { month: "short" }, { month: "long", year: "numeric" },
      { weekday: "short", day: "numeric" }, { weekday: "long", day: "numeric", month: "short" }, { day: "numeric", month: "short", year: "numeric" }, { weekday: "long", day: "numeric", month: "long", year: "numeric" }, {}, { hour: "numeric" }];
    const diff = []; let n = 0;
    for (const dt of dates) for (const l of locs) for (const o of opts) { n++; const a = dt.toLocaleDateString(l, o), c = formatDate(dt, l, o); if (a !== c) diff.push({ d: String(dt), l, o, a, c }); }
    return { n, diffs: diff.length, diff: diff.slice(0, 5) };
  });
  ok(`dates in words are the same as before for all ${d.n} dates × languages × looks (the invalid date too)`, d.diffs === 0, d);
  await ctx.close();
}

// --- 3. what the start runs ------------------------------------------------------------------------------------------
{
  const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
  const swept = ["ActionPoints.tsx", "ChartViews.tsx", "DailySession.tsx", "EveningPath.tsx", "Examples.tsx", "IslandStats.tsx", "PathParts.tsx", "ReasonSheet.tsx", "TrendChart.tsx", "WeekChest.tsx"].map((f) => "src/components/" + f).concat(["src/lib/doctorReport.ts", "src/lib/weekRange.ts"]);
  const left = swept.filter((f) => /\.toLocaleDateString\(/.test(read(f)));
  ok(`no date in ${swept.length} swept files builds its own formatter each time`, left.length === 0, left);
  let others = []; try { others = execSync(`git grep -l "toLocaleDateString(" -- src`, { cwd: ROOT, encoding: "utf8" }).trim().split("\n").filter(Boolean); } catch { /* none left */ }
  console.log(`INFO  files that still write dates the slow way (not hot at the start): ${others.join(", ") || "none"}`);
  ok("the app's header height is no longer a state that draws the whole app again", !/setHeaderH/.test(read("src/pages/Index.tsx")));
  ok("Mixpanel comes without its session recorder", /mixpanel-browser\/dist\/mixpanel-core\.cjs\.js/.test(read("src/lib/analytics.ts")));
  ok("the old screens load only for the old look", /lazy\(\(\) => import\("\.\/classic\/ClassicIndex"\)\)/.test(read("src/App.tsx")) && !/^import ClassicIndex/m.test(read("src/App.tsx")));
}

// --- 4. with --build: the first file and a timed cold start ----------------------------------------------------------
if (process.argv.includes("--build")) {
  const dist = path.resolve(D, "dist");
  execSync(`npx vite build --outDir "${dist}" --emptyOutDir`, { cwd: ROOT, stdio: "ignore" });
  const assets = fs.readdirSync(path.join(dist, "assets"));
  const start = assets.find((f) => /^startApp-.*\.js$/.test(f)), startJs = fs.readFileSync(path.join(dist, "assets", start), "utf8");
  const classic = assets.find((f) => /^ClassicIndex-.*\.js$/.test(f));
  const startBytes = fs.statSync(path.join(dist, "assets", start)).size;
  ok(`the first file is ${(startBytes / 1e6).toFixed(2)} MB (3.69 MB before), under 2.9 MB`, startBytes < 2.9e6);
  ok("no session recorder (rrweb) in it", !/rrweb/.test(startJs));
  ok("the charts library and the old screens are in a file of their own, loaded only for the old look", !!classic && !/recharts-wrapper/.test(startJs) && /recharts-wrapper/.test(fs.readFileSync(path.join(dist, "assets", classic), "utf8")));
  // a cold start, 4x slower CPU, the long tasks until Today's steps are drawn
  const TYPES = { ".js": "text/javascript", ".css": "text/css", ".html": "text/html", ".webp": "image/webp", ".png": "image/png", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".mp3": "audio/mpeg" };
  const server = http.createServer((req, res) => {
    let f = path.join(dist, decodeURIComponent(req.url.split("?")[0]));
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(dist, "index.html");
    res.writeHead(200, { "content-type": TYPES[path.extname(f)] ?? "application/octet-stream" }); fs.createReadStream(f).pipe(res);
  }).listen(8096);
  const sp = await (await b.newContext()).newPage();
  await sp.goto(URL); await wait(sp, 900); await seed(sp, "demo");
  const snap = await sp.evaluate(() => Object.fromEntries(Object.keys(localStorage).map((k) => [k, localStorage.getItem(k)])));
  // IndexedDB/other stores are per origin: the seed goes through localStorage only if storage.ts keeps it there
  for (let run = 0; run < 2; run++) {
    const ctx = await b.newContext({ viewport: { width: 402, height: 874 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true });
    await ctx.addInitScript((snap) => {
      if (!sessionStorage.getItem("seeded")) { localStorage.clear(); for (const [k, v] of Object.entries(snap)) localStorage.setItem(k, v); sessionStorage.setItem("seeded", "1"); }
      window.__lt = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lt.push(Math.round(e.duration)); }).observe({ type: "longtask", buffered: true });
    }, snap);
    const p = await ctx.newPage(); p.on("pageerror", (e) => errs.push(e.message));
    await (await ctx.newCDPSession(p)).send("Emulation.setCPUThrottlingRate", { rate: 4 });
    await p.goto("http://localhost:8096/");
    await p.waitForSelector("[data-path-stop]", { timeout: 60000 });
    const at = await p.evaluate(() => Math.round(performance.now()));
    await wait(p, 3000);
    const lt = await p.evaluate(() => window.__lt);
    console.log(`INFO  cold start (4x slower CPU), run ${run + 1}: steps drawn at ${at} ms (before: 9.3–12.8 s), long tasks ${lt.length}, ${lt.reduce((a, x) => a + x, 0)} ms in all (before: 6.5–9.6 s), the longest ${Math.max(...lt)} ms (before: 2.5–2.9 s)`);
    await ctx.close();
  }
  server.close();
}

ok("no page errors", errs.length === 0, errs);
console.log(fails ? `${fails} FAILED` : "all passed");
await b.close();
