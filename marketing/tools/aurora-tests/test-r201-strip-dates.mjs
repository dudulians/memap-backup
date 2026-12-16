// r201 (her note, Dec 10 2026, after 2.0.2 went out): «может быть, делать все-таки даты… я листаю назад, и там у меня
// есть незаполненный понедельник, пятница, а все еще на четверге зависает… если будет сверху проматываться на другие
// дни, то будет мислидить, что понедельник сегодняшний или прошлый».
//  D. Each day of the top strip is its weekday over its date: «Пн / 7», "Mon / 7" (the bare letter could be any Monday).
//  F. The strip follows the week in view: scrolled back into last week it shows last week (Mon Nov 30 .. Sun Dec 6) with
//     its answered days gold and the days before the start faint; the header names the day in view ("Fri 4").
//  T. A tap on a day of that week brings its light to the middle; a missed one says "Not filled".
//  B. Back down to today: the strip is this week again.
// The path: begun Thu Dec 3, today Thu Dec 10, answered Dec 3, 4, 5 and 7 (as r200 M).
// EN + RU. Run from marketing/tools:  MEMAP_URL=http://localhost:8087/ node aurora-tests/test-r201-strip-dates.mjs [--shots] [--tag was]
import { chromium } from "playwright-core";
import { mkdirSync } from "fs";
const URL = process.env.MEMAP_URL ?? "http://localhost:8087/";
const SHOTS = process.argv.includes("--shots");
const TAG = process.argv.includes("--tag") ? process.argv[process.argv.indexOf("--tag") + 1] : "now";
const ONLY_SHOTS = TAG !== "now";
const D = `./aurora-tests/work/r201`; mkdirSync(D, { recursive: true });
const b = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });
const errs = [], out = {}, fails = [];
const ok = (name, cond, info = "") => { if (ONLY_SHOTS) return; out[name] = cond ? "ok" : `FAIL ${typeof info === "string" ? info : JSON.stringify(info)}`.slice(0, 700); if (!cond) fails.push(name); };

const seed = (p, lang, START, answered) => p.evaluate(async ({ lang, answered, START }) => {
  localStorage.clear();
  const set = { memap_ui: "new", memap_links_view: "list", memap_tour_seen: "true", memap_tour_completed: "1", memap_tips_seen: JSON.stringify(["any-order"]), memap_avatar: "11_otter",
    memap_language: lang, memap_language_chosen: "1", memap_theme: "aurora-light", memap_discover_seen: JSON.stringify({ tour: "2026-01-01" }), memap_first_link_seen: "before",
    // the missed-days card would cover the strip's neighbourhood: hidden for these days
    memap_fill_card_hidden: JSON.stringify(["2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06", "2026-12-07", "2026-12-08", "2026-12-09"]) };
  for (const [k, v] of Object.entries(set)) localStorage.setItem(k, v);
  const dz = await import("/src/lib/doors.ts"), st = await import("/src/lib/storage.ts");
  const ids = await dz.ensureTemplates(["migraine", "slept-enough", "felt-stressed", "drank-water"]);
  const at = new Date(`${START}T09:00:00`).toISOString();
  await st.saveTrackers((await st.getTrackers()).map((t) => ({ ...t, createdAt: at })));
  localStorage.setItem("memap_onboarded_at", at);
  localStorage.setItem("memap_path_start", START);
  localStorage.setItem("memap_door", JSON.stringify({ id: "migraine", trackerId: ids[0], contextTrackerIds: [], startedAt: START }));
  const E = [];
  for (const d of answered) ids.forEach((id, i) => E.push({ id: `${d}-${i}`, trackerId: id, date: d, value: i % 2 === 0, createdAt: new Date(`${d}T21:00:00`).toISOString() }));
  await st.saveEntries(E);
}, { lang, answered, START });
const strip = (p) => p.$$eval("[data-week-strip] [data-strip-cell]", (els) => els.map((e) => {
  const dot = e.querySelector("[data-strip-date]") ?? e.querySelector("span");
  return { d: e.getAttribute("data-strip-cell"), off: e.disabled, before: e.hasAttribute("data-strip-before"), name: e.querySelector("[data-strip-name]")?.textContent.trim() ?? null, num: dot?.textContent.trim(), gold: /gradient/.test(getComputedStyle(dot).backgroundImage), on: e.getAttribute("aria-current") === "date" };
}));
const header = (p) => p.$eval("[data-strip-day-line]", (e) => e.textContent.trim()).catch(() => "");
// a light of another week to the middle, as a finger would scroll (a wheel turn, then settle)
const scrollToDay = async (p, day) => {
  await p.mouse.move(195, 500); await p.mouse.wheel(0, -40); await p.waitForTimeout(200);
  await p.evaluate((day) => (document.querySelector(`.path-box [data-day="${day}"] button, .path-box [data-day="${day}"]`) ?? document.querySelectorAll(".path-box [data-path-stop], .path-box button")[2])?.scrollIntoView({ block: "center" }), day);
  await p.waitForTimeout(900);
};

for (const lang of ["en", "ru"]) {
  const RU = lang === "ru";
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, timezoneId: "Asia/Dubai", locale: RU ? "ru-RU" : "en-US" });
  const p = await ctx.newPage(); p.on("pageerror", (e) => errs.push(`${lang}: ${e.message}`));
  await p.clock.install({ time: new Date(2026, 11, 10, 20, 0, 0) });
  await p.goto(URL, { timeout: 120000 }); await p.waitForTimeout(900);
  await seed(p, lang, "2026-12-03", ["2026-12-03", "2026-12-04", "2026-12-05", "2026-12-07"]);
  await p.reload(); await p.waitForTimeout(2800);
  await p.waitForSelector("[data-week-strip] [data-strip-cell]", { timeout: 30000 }).catch(async () => { await p.screenshot({ path: `${D}/${lang}-no-strip.png` }); });

  // D: this week, weekday over date
  let s = await strip(p);
  ok(`${lang} D: this week Mon Dec 7 .. Sun Dec 13`, s.length === 7 && s[0].d === "2026-12-07" && s[6].d === "2026-12-13", s);
  ok(`${lang} D: weekday names`, RU ? s[0].name === "Пн" && s[4].name === "Пт" && s[6].name === "Вс" : s[0].name === "Mon" && s[3].name === "Thu" && s[6].name === "Sun", s.map((x) => x.name));
  ok(`${lang} D: dates in the dots`, s.map((x) => x.num).join() === "7,8,9,10,11,12,13", s.map((x) => x.num));
  ok(`${lang} D: Monday the 7th answered (gold), Tuesday not`, s[0].gold && !s[1].gold, s);
  if (SHOTS) await p.screenshot({ path: `${D}/${lang}-${TAG}-this-week.png`, clip: { x: 0, y: 0, width: 390, height: 420 } });

  // F: scrolled back to Friday Dec 4
  await scrollToDay(p, "2026-12-04");
  s = await strip(p);
  const h = await header(p);
  ok(`${lang} F: scrolled back, the strip is last week (Nov 30 .. Dec 6)`, s[0]?.d === "2026-11-30" && s[6]?.d === "2026-12-06", s.map((x) => x.d));
  ok(`${lang} F: its dates 30, 1 .. 6`, s.map((x) => x.num).join() === "30,1,2,3,4,5,6", s.map((x) => x.num));
  ok(`${lang} F: Dec 3, 4, 5 gold; Nov 30 – Dec 2 before the start, to tap and fill in (v216: no longer faint)`, s[3].gold && s[4].gold && s[5].gold && !s[6].gold && s.slice(0, 3).every((x) => !x.off && x.before) && s.slice(3).every((x) => !x.off && !x.before), s);
  // (the path's middle sits a little above the screen's: the light in it is Friday or Saturday)
  const lit = s.findIndex((x) => x.on);
  ok(`${lang} F: the day in the middle is lit in the strip and named in the header`, (lit === 4 || lit === 5) && h.startsWith(`${s[lit]?.name} ${s[lit]?.num}`), { h, on: s.map((x) => x.on) });
  if (SHOTS) await p.screenshot({ path: `${D}/${lang}-${TAG}-scrolled-back.png`, clip: { x: 0, y: 0, width: 390, height: 844 } });

  // T: tap Sunday the 6th (missed) in the strip
  if (!ONLY_SHOTS) {
    await p.locator('[data-strip-cell="2026-12-06"]').click(); await p.waitForTimeout(1300);
    s = await strip(p);
    const h2 = await header(p);
    const mid = await p.evaluate(() => {
      const el = document.querySelector('.path-box [data-day="2026-12-06"]'), main = el?.closest("main");
      if (!el || !main) return null;
      const box = el.closest(".path-box").getBoundingClientRect(), mr = main.getBoundingClientRect();
      return Math.round(box.top + Number(el.dataset.cy) - mr.top);
    });
    ok(`${lang} T: Sunday the 6th lit, header "${RU ? "Вс 6 · Не заполнен" : "Sun 6 · Not filled"}"`, s[6]?.on && h2 === (RU ? "Вс 6 · Не заполнен" : "Sun 6 · Not filled"), { h2, on: s.map((x) => x.on) });
    ok(`${lang} T: its light came to the screen's middle`, mid !== null && mid > 250 && mid < 600, mid);
  }

  // B: back down to today
  await p.mouse.move(195, 500); await p.mouse.wheel(0, 40); await p.waitForTimeout(200);
  await p.evaluate(() => document.querySelector('[data-path-stop]')?.closest(".path-box")?.scrollIntoView({ block: "start" }));
  await p.evaluate(() => { const el = [...document.querySelectorAll(".path-box [data-day='2026-12-10']")].pop(); el?.scrollIntoView({ block: "center" }); });
  await p.waitForTimeout(900);
  s = await strip(p);
  ok(`${lang} B: back at today, the strip is this week again`, s[0]?.d === "2026-12-07" && s[6]?.d === "2026-12-13", s.map((x) => x.d));
  await ctx.close();
}

await b.close();
if (ONLY_SHOTS) { console.log("shots", TAG, "errs", JSON.stringify(errs)); process.exit(0); }
console.log(JSON.stringify(out, null, 1));
console.log("fails", JSON.stringify(fails), "errs", JSON.stringify(errs));
process.exit(fails.length || errs.length ? 1 : 0);
