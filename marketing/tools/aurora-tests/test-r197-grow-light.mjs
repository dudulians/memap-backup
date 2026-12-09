// r197 (her phone notes on 2.0.2, Dec 9 2026).
//  A. A white square lit up over "When to act": a step opened that sheet on the World, and the World, just opened,
//     played "Your island grew" behind it — the light framed where the island stands under the sheet. The World's own
//     moments (an island grew, the first link) now wait until nothing is open over the World.
//  B. «жёлтые… я должна на него нажимать?»: gold is what's done, yet "Your island grew" stood gold before it was ever
//     seen. It is a step to do now (its own colour, the Start bubble on it) until its moment is seen; then gold.
// Run from marketing/tools:  MEMAP_URL=http://localhost:8087/ node aurora-tests/test-r197-grow-light.mjs [--shots]
import { chromium } from "playwright-core";
import { mkdirSync } from "fs";
const URL = process.env.MEMAP_URL ?? "http://localhost:8080/";
const SHOTS = process.argv.includes("--shots");
const D = `./aurora-tests/work/r197`; mkdirSync(D, { recursive: true });
const b = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });
const errs = [], out = {}, fails = [];
const ok = (name, cond, info = "") => { out[name] = cond ? "ok" : `FAIL ${typeof info === "string" ? info : JSON.stringify(info)}`.slice(0, 700); if (!cond) fails.push(name); };

// Me grows to stage 3 with today's answers (as r44), everything else of the day answered too; the tours are seen
const seed = async (p, lang) => {
  await p.goto(URL); await p.waitForTimeout(900);
  await p.evaluate(async (lang) => {
    const iso = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
    const g = await import("/src/lib/demoDataGenerator.ts"), I = await import("/src/lib/islands.ts");
    let T = [], E = [];
    for (const id of ["showcase", "body"]) { const r = g.generateDemoData(id); T = T.concat(r.newTrackers); E = E.concat(r.newEntries); }
    const seen = new Set(); T = T.filter((t) => { if (seen.has(t.title)) return false; seen.add(t.title); return true; });
    const ids = new Set(T.map((t) => t.id)); E = E.filter((e) => ids.has(e.trackerId));
    const me = new Set(T.filter((t) => I.islandOf(t) === "me").map((t) => t.id));
    const keep = new Set([0, 1, 2, 3, 4, 5, 6].map(iso));
    E = E.filter((e) => !me.has(e.trackerId) || keep.has(e.date));
    for (const t of T) if (!t.archived && !E.some((e) => e.trackerId === t.id && e.date === iso(0))) E.push({ id: "t" + t.id, trackerId: t.id, date: iso(0), value: false });
    localStorage.clear();
    const set = { memap_trackers: JSON.stringify(T), memap_entries: JSON.stringify(E), memap_ui: "new", memap_tour_seen: "true", memap_tour_completed: "1", memap_tour_world: "1", memap_tour_today: "1",
      memap_language_chosen: "true", memap_language: lang, memap_theme: "aurora-light", memap_first_link_seen: "before", memap_tips_seen: JSON.stringify(["any-order", "block:world"]),
      memap_ab_onb: "A", memap_discover_seen: JSON.stringify({ tour: iso(1) }) };
    for (const [k, v] of Object.entries(set)) localStorage.setItem(k, v);
  }, lang);
  await p.reload(); await p.waitForTimeout(2600);
};
// the grew light's look: disc-current / disc-todo / disc-done, found by its name
const LOOK = () => { const el = [...document.querySelectorAll("button[data-path-stop]")].find((x) => /подрос|grew/i.test(x.getAttribute("aria-label") || "")); return el ? ([...el.classList].find((c) => c.startsWith("disc-")) || "").slice(5) : null; };
const grewStep = (p) => p.evaluate(async () => {
  const P = await import("/src/lib/pathSteps.ts");
  const m = P.pathModel(JSON.parse(localStorage.getItem("memap_trackers")), JSON.parse(localStorage.getItem("memap_entries")));
  const s = m.steps.find((x) => x.kind === "grew");
  return s ? { done: s.done, at: m.steps.indexOf(s), current: m.current, island: s.island, stage: s.stage } : null;
});

for (const lang of ["ru", "en"]) {
  // ---------- B. the grew light: to do until seen, then gold ----------
  {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: lang === "ru" ? "ru-RU" : "en-US" });
    const p = await ctx.newPage(); p.on("pageerror", (e) => errs.push(`${lang}: ${e.message}`));
    await seed(p, lang);
    const before = await grewStep(p);
    ok(`${lang} B: "island grew" is the step to do while unseen`, before && before.done === false && before.at === before.current, before);
    if (SHOTS) await p.screenshot({ path: `${D}/${lang}-path-unseen.png` });
    // the light itself looks like a step to do, not gold
    const look = await p.evaluate(LOOK);
    ok(`${lang} B: the light is not gold before`, look && look !== "done" && look !== "gold", look);
    // the moment, seen (as from the step's sheet or the World): then gold, and the bubble goes on
    await p.evaluate(async () => { const G = await import("/src/lib/growMoment.ts"); const P = await import("/src/lib/pathSteps.ts");
      const m = P.pathModel(JSON.parse(localStorage.getItem("memap_trackers")), JSON.parse(localStorage.getItem("memap_entries")));
      const s = m.steps.find((x) => x.kind === "grew"); for (const g of s.grew ?? [{ island: s.island, stage: s.stage }]) G.markGrowSeen(g.island, g.stage);
      window.dispatchEvent(new Event("memap-grow-seen")); window.dispatchEvent(new CustomEvent("memap-path-refresh")); });
    await p.waitForTimeout(900);
    const after = await grewStep(p);
    ok(`${lang} B: seen, it is done (gold) and behind the next step`, after && after.done === true && after.at < (after.current < 0 ? 99 : after.current), after);
    const lookAfter = await p.evaluate(LOOK);
    ok(`${lang} B: the light is gold after`, lookAfter === "done", lookAfter);
    if (SHOTS) await p.screenshot({ path: `${D}/${lang}-path-seen.png` });
    await ctx.close();
  }
  // ---------- C. the real tap: "See it" plays the moment, then the light is gold ----------
  {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: lang === "ru" ? "ru-RU" : "en-US" });
    const p = await ctx.newPage(); p.on("pageerror", (e) => errs.push(`${lang}: ${e.message}`));
    await seed(p, lang);
    const see = p.locator("button.path-start").filter({ hasText: lang === "ru" ? /^Смотреть$/ : /^See it$/ }).first();
    ok(`${lang} C: the bubble says what to tap`, (await see.count()) === 1, await see.count());
    await see.click(); await p.waitForTimeout(2800);
    const shown = await p.evaluate(() => ({ card: !!document.querySelector(".tour .tour-card"), sheet: !!document.querySelector('[role="dialog"]:not(.tour)') }));
    ok(`${lang} C: the tap shows the island growing, nothing under it`, shown.card && !shown.sheet, shown);
    if (SHOTS) await p.screenshot({ path: `${D}/${lang}-tap-moment.png` });
    await p.locator(".tour .tour-card button").first().click(); await p.waitForTimeout(700);
    await p.evaluate(() => window.dispatchEvent(new CustomEvent("memap-switch-tab", { detail: { tab: "cards" } }))); await p.waitForTimeout(1500);
    const lookBack = await p.evaluate(LOOK);
    ok(`${lang} C: back on Today the light is gold`, lookBack === "done", lookBack);
    await ctx.close();
  }
  // ---------- A. When to act opened from a step: no moment over the sheet ----------
  {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: lang === "ru" ? "ru-RU" : "en-US" });
    const p = await ctx.newPage(); p.on("pageerror", (e) => errs.push(`${lang}: ${e.message}`));
    await seed(p, lang);
    await p.evaluate(() => window.dispatchEvent(new CustomEvent("memap-switch-tab", { detail: { tab: "patterns", open: "all", section: "signals", back: true } })));
    await p.waitForTimeout(2600);
    if (SHOTS) await p.screenshot({ path: `${D}/${lang}-act-sheet.png` });
    const over = await p.evaluate(() => ({ sheet: !!document.querySelector('[role="dialog"]:not(.tour)'), moment: !!document.querySelector(".tour") }));
    ok(`${lang} A: When to act open, no "island grew" light over it`, over.sheet && !over.moment, over);
    // closed while still on the World: the moment plays then, on the World itself
    await p.evaluate(() => window.dispatchEvent(new CustomEvent("memap-switch-tab", { detail: { tab: "patterns" } })));
    await p.keyboard.press("Escape"); await p.waitForTimeout(400);
    const stillOpen = await p.evaluate(() => !!document.querySelector('[role="dialog"]:not(.tour)'));
    if (stillOpen) { const x = p.locator('[role="dialog"] button[aria-label]').first(); if (await x.count()) await x.click().catch(() => {}); }
    await p.waitForTimeout(3400);
    const tab = await p.evaluate(() => ({ moment: !!document.querySelector(".tour .tour-card"), sheet: !!document.querySelector('[role="dialog"]:not(.tour)'), today: !!document.querySelector("[data-path]") }));
    if (SHOTS) await p.screenshot({ path: `${D}/${lang}-after-close.png` });
    // either the moment now plays on a clear World, or the close took her back to Today (the step's "back"): never over a sheet
    ok(`${lang} A: after closing, never a moment over a sheet`, !(tab.moment && tab.sheet), tab);
    out[`${lang} A: after closing`] = JSON.stringify(tab);
    await ctx.close();
  }
}

await b.close();
console.log(JSON.stringify(out, null, 1));
console.log("fails", JSON.stringify(fails), "errs", JSON.stringify(errs));
process.exit(fails.length || errs.length ? 1 : 0);
