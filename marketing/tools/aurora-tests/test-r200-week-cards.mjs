// r200 (her notes on build 79, Dec 9 2026 night).
//  W. «Верхнюю строку с понедельника по воскресенье. Если человек зашел в четверг, ничего, с середины недели будет»:
//     weeks run Monday to Sunday. A path begun on a Thursday: the strip is Mon..Sun, Mon–Wed faint and not to tap,
//     no "Not filled" days on the path for them, the week's report on Sunday.
//  S. A path begun on a Saturday: two evenings left, so the first report needs two (no "A quiet week" on day 1).
//  M. The model: begun Thu Dec 3, today Thu Dec 10 → week 2 (Mon Dec 7 .. Sun Dec 13), week 1 = Mon Nov 30 .. Sun Dec 6.
//  K. Saved reports sit under the Monday week of their first day (a report saved under another number moves there).
//  C. «Форматирование уродское там, где есть действия… слишком заокругленные бока, между ними нету спейса»: in the
//     try picker the ideas had no room between them (each sat in a display:contents box, where margins do nothing);
//     now 12 px between choice rows, corners 16 px instead of 24 (also the plan sheet, the link's order rows,
//     onboarding's yes-is pair). The island row above the ideas folded to nothing under a long list (a scroll row in a
//     scrolling column gives way first): it keeps its height now, as do the four other scroll rows of the app.
// EN + RU. Run from marketing/tools:  MEMAP_URL=http://localhost:8087/ node aurora-tests/test-r200-week-cards.mjs [--shots]
import { chromium } from "playwright-core";
import { mkdirSync } from "fs";
const URL = process.env.MEMAP_URL ?? "http://localhost:8087/";
const SHOTS = process.argv.includes("--shots");
const D = `./aurora-tests/work/r200`; mkdirSync(D, { recursive: true });
const b = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });
const errs = [], out = {}, fails = [];
const ok = (name, cond, info = "") => { out[name] = cond ? "ok" : `FAIL ${typeof info === "string" ? info : JSON.stringify(info)}`.slice(0, 600); if (!cond) fails.push(name); };

const open = async (lang, when) => {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, timezoneId: "Asia/Dubai", locale: lang === "ru" ? "ru-RU" : "en-US" });
  const p = await ctx.newPage(); p.on("pageerror", (e) => errs.push(`${lang}: ${e.message}`));
  if (when) await p.clock.install({ time: when });
  await p.goto(URL); await p.waitForTimeout(900);
  return { ctx, p };
};
// a path that began on START, answered on the given days (as r97)
const seed = (p, lang, START, answered, extra = {}) => p.evaluate(async ({ lang, answered, START, extra }) => {
  localStorage.clear();
  const set = { memap_ui: "new", memap_links_view: "list", memap_tour_seen: "true", memap_tour_completed: "1", memap_tips_seen: JSON.stringify(["any-order"]), memap_avatar: "11_otter",
    memap_language: lang, memap_language_chosen: "1", memap_theme: "aurora-light", memap_discover_seen: JSON.stringify({ tour: "2026-01-01" }), memap_first_link_seen: "before" };
  for (const [k, v] of Object.entries({ ...set, ...extra })) localStorage.setItem(k, v);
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
}, { lang, answered, START, extra });
const model = (p) => p.evaluate(async () => {
  const ps = await import("/src/lib/pathSteps.ts"), st = await import("/src/lib/storage.ts");
  const m = ps.pathModel(await st.getTrackers(), await st.getEntries());
  return { week: m.week, dayInWeek: m.dayInWeek, weekDates: m.weekDates, reportIn: m.reportIn, quietWeek: m.quietWeek, weekComplete: m.weekComplete, pastWeeks: m.pastWeeks.map((w) => ({ first: w.dates[0], last: w.dates[6], quiet: w.quiet })), steps: m.steps.map((s) => s.id) };
});
const strip = (p) => p.$$eval("[data-week-strip] [data-strip-cell]", (els) => els.map((e) => ({ d: e.getAttribute("data-strip-cell"), off: e.disabled, letter: (e.querySelector("[data-strip-name]") ?? e).textContent.trim() })));
const pathText = (p) => p.evaluate(() => document.body.innerText);

for (const lang of ["en", "ru"]) {
  const RU = lang === "ru";
  const notFilled = RU ? "Не заполнен" : "Not filled";
  // ---------- W: begun Thursday Dec 10, today ----------
  {
    const { ctx, p } = await open(lang, new Date(2026, 11, 10, 20, 0, 0));
    await seed(p, lang, "2026-12-10", []);
    await p.reload(); await p.waitForTimeout(2600);
    const s = await strip(p);
    ok(`${lang} W: the strip runs Monday to Sunday`, s.length === 7 && s[0].d === "2026-12-07" && s[6].d === "2026-12-13", s);
    ok(`${lang} W: Mon–Wed before the start are faint, not to tap`, s.slice(0, 3).every((x) => x.off) && s.slice(3).every((x) => !x.off), s);
    ok(`${lang} W: weekday names (r201: "Mon", not "M")`, RU ? s[0].letter === "Пн" && s[6].letter === "Вс" : s[0].letter === "Mon" && s[6].letter === "Sun", s.map((x) => x.letter));
    const txt = await pathText(p);
    ok(`${lang} W: no "${notFilled}" days on the path`, !txt.includes(notFilled), txt.slice(0, 300));
    const m = await model(p);
    ok(`${lang} W: week 1, Thursday is day 4 of it, report on Sunday in 4 evenings`, m.week === 0 && m.dayInWeek === 3 && m.reportIn === 4 && !m.quietWeek, m);
    ok(`${lang} W: the report node says so`, txt.includes(RU ? "через 4 вечера" : "in 4 evenings"), "");
    if (SHOTS) await p.screenshot({ path: `${D}/${lang}-thursday.png` });
    await ctx.close();
  }
  // ---------- S: begun Saturday Dec 12 ----------
  {
    const { ctx, p } = await open(lang, new Date(2026, 11, 12, 20, 0, 0));
    await seed(p, lang, "2026-12-12", []);
    await p.reload(); await p.waitForTimeout(2600);
    const m = await model(p);
    ok(`${lang} S: begun Saturday: no quiet week, report in 2 evenings`, !m.quietWeek && m.reportIn === 2, m);
    const txt = await pathText(p);
    ok(`${lang} S: no "quiet week" on day 1`, !txt.includes(RU ? "тихая" : "a quiet week"), txt.slice(0, 200));
    await ctx.close();
  }
  {
    // Sunday evening, both evenings answered: the first report is ready
    const { ctx, p } = await open(lang, new Date(2026, 11, 13, 21, 30, 0));
    await seed(p, lang, "2026-12-12", ["2026-12-12", "2026-12-13"]);
    await p.reload(); await p.waitForTimeout(2600);
    const m = await model(p);
    ok(`${lang} S: Sunday, two evenings: the week's report is ready`, m.weekComplete, m);
    await ctx.close();
  }
  // ---------- M: begun Thu Dec 3, today Thu Dec 10 ----------
  {
    const { ctx, p } = await open(lang, new Date(2026, 11, 10, 20, 0, 0));
    await seed(p, lang, "2026-12-03", ["2026-12-03", "2026-12-04", "2026-12-05", "2026-12-07"]);
    await p.reload(); await p.waitForTimeout(2600);
    const m = await model(p);
    ok(`${lang} M: week 2 is Mon Dec 7 .. Sun Dec 13, today day 4`, m.week === 1 && m.weekDates[0] === "2026-12-07" && m.weekDates[6] === "2026-12-13" && m.dayInWeek === 3, m);
    ok(`${lang} M: week 1 is Mon Nov 30 .. Sun Dec 6, with a report (3 evenings)`, m.pastWeeks[0]?.first === "2026-11-30" && m.pastWeeks[0]?.last === "2026-12-06" && !m.pastWeeks[0].quiet, m.pastWeeks);
    ok(`${lang} M: last week's report waits as a step`, m.steps.includes("report"), m.steps);
    const txt = await pathText(p);
    const s = await strip(p);
    ok(`${lang} M: strip Mon..Sun, all open`, s[0].d === "2026-12-07" && s.every((x) => !x.off), s);
    // K: reports under the Monday week of their first day
    const k = await p.evaluate(async () => {
      const ps = await import("/src/lib/pathSteps.ts");
      const rec = (first) => ({ openedAt: first, lines: [], reward: "rainbow", dates: Array.from({ length: 7 }, (_, i) => ps.addDaysIso(first, i)) });
      localStorage.setItem("memap_week_chests", JSON.stringify({ 0: rec("2026-12-03"), 3: rec("2026-12-07") }));
      const c = ps.getChests();
      return { keys: Object.keys(c).sort(), k0: c[0]?.dates?.[0], k1: c[1]?.dates?.[0], saved: Object.keys(JSON.parse(localStorage.getItem("memap_week_chests"))).sort() };
    });
    ok(`${lang} K: a report saved under week 4 with days from Dec 7 moves to week 2; Dec 3's stays in week 1`, k.keys.join() === "0,1" && k.k0 === "2026-12-03" && k.k1 === "2026-12-07" && k.saved.join() === "0,1", k);
    await ctx.close();
  }
  // ---------- C: the try picker's ideas ----------
  {
    const { ctx, p } = await open(lang);
    await p.evaluate(async (lang) => {
      const iso = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
      const g = await import("/src/lib/demoDataGenerator.ts");
      let T = [], E = [];
      for (const id of ["showcase", "body"]) { const r = g.generateDemoData(id); T = T.concat(r.newTrackers); E = E.concat(r.newEntries); }
      const seen = new Set(); T = T.filter((t) => { if (seen.has(t.title)) return false; seen.add(t.title); return true; });
      const ids = new Set(T.map((t) => t.id)); E = E.filter((e) => ids.has(e.trackerId));
      localStorage.clear();
      const set = { memap_trackers: JSON.stringify(T), memap_entries: JSON.stringify(E), memap_ui: "new", memap_tour_seen: "true", memap_tour_completed: "1", memap_tour_world: "1", memap_tour_today: "1",
        memap_language_chosen: "true", memap_language: lang, memap_theme: "aurora-light", memap_first_link_seen: "before", memap_tips_seen: JSON.stringify(["any-order", "block:world", "block:helps"]), memap_ab_onb: "A", memap_discover_seen: JSON.stringify({ tour: iso(1) }) };
      for (const [k, v] of Object.entries(set)) localStorage.setItem(k, v);
    }, lang);
    await p.reload(); await p.waitForTimeout(2600);
    await p.evaluate(() => window.dispatchEvent(new CustomEvent("memap-switch-tab", { detail: { tab: "patterns" } }))); await p.waitForTimeout(1500);
    await p.evaluate(() => window.dispatchEvent(new CustomEvent("memap-open-helps", { detail: {} }))); await p.waitForTimeout(1800);
    await p.locator('[role="dialog"] .raised-btn').last().click(); await p.waitForTimeout(1400);
    // the picker is the top sheet (What helps stays under it, with its own chips)
    const top = p.locator('[role="dialog"]').last(), chips = top.locator('.chip.has-icon');
    const rows = [];
    for (let i = 0; i < Math.min(await chips.count(), 6); i++) {
      await chips.nth(i).scrollIntoViewIfNeeded(); await chips.nth(i).click(); await p.waitForTimeout(500);
      rows.push(await p.evaluate(() => {
        const d = [...document.querySelectorAll('[role="dialog"]')].pop();
        const r = [...d.querySelectorAll("button[aria-pressed]:not(.chip), input[placeholder]")].map((e) => { const b = e.getBoundingClientRect(); return { top: b.top, bottom: b.bottom, rad: parseFloat(getComputedStyle(e).borderTopLeftRadius) }; });
        const c = d.querySelector(".chip.has-icon.is-on")?.getBoundingClientRect();
        const chipSeen = !!c && c.height > 30 && !!document.elementFromPoint(Math.max(c.left + 20, 30), c.top + c.height / 2)?.closest(".chip");
        return { gaps: r.slice(1).map((x, j) => Math.round(x.top - r[j].bottom)), rads: [...new Set(r.map((x) => x.rad))], chipSeen };
      }));
    }
    const gaps = rows.flatMap((r) => r.gaps), rads = [...new Set(rows.flatMap((r) => r.rads))];
    ok(`${lang} C: at least 12 px between every two choices (${gaps.length} gaps on ${rows.length} islands)`, gaps.length > 3 && gaps.every((g) => g >= 12), gaps);
    ok(`${lang} C: the island row stays in view above a long list (it folded to nothing before)`, rows.length > 0 && rows.every((r) => r.chipSeen), rows.map((r) => r.chipSeen));
    ok(`${lang} C: choice corners 16 px`, rads.length === 1 && rads[0] === 16, rads);
    await chips.first().click(); await p.waitForTimeout(400); await top.locator('button[aria-pressed]:not(.chip)').nth(1).click(); await p.waitForTimeout(400);
    if (SHOTS) await p.screenshot({ path: `${D}/${lang}-picker-after.png` });
    await ctx.close();
  }
}
// the other choice rows of the same kind: corners 16 px in the source
{
  const { readFileSync } = await import("fs");
  const src = (f) => readFileSync(`../../src/components/${f}`, "utf8");
  const exp = src("ExperimentSheet.tsx"), act = src("ActionPoints.tsx"), link = src("LinkParts.tsx");
  ok("C: no 24 px choice rows left in the try picker, the plan sheet and the link's order rows",
    !/min-h-14 w-full items-center gap-3 rounded-2xl/.test(exp + act) && !/h-14 w-full rounded-2xl border/.test(exp + act) && !/min-h-12 w-full items-center gap-3 rounded-2xl/.test(link) && !/pick-on flex min-h-12 items-center gap-3 rounded-2xl/.test(link), "");
  ok("C: no display:contents box inside a margin-spaced list in the picker", !/space-y-[\d.]+">\s*\n[^]*?className="contents"/.test(exp.split("Which change")[1]?.slice(0, 1500) ?? ""), "");
}

await b.close();
console.log(JSON.stringify(out, null, 1));
console.log("fails", JSON.stringify(fails), "errs", JSON.stringify(errs));
process.exit(fails.length || errs.length ? 1 : 0);
