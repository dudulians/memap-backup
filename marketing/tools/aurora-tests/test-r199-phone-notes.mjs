// r199 (her phone notes, Dec 9 2026 evening).
//  N. A step's push read «Сегодня убери телефон за час до сна. Даже «нет» вечером полезно: видно, каким бывает день
//     без этого» — is it about the step or about answering? Every day line now says the day of the test and, where
//     it matters, that MeMap asks in the evening if it worked out. The weekly goal counts in the right form.
//  W. The week strip on Today read «Ч П С В П В С»: two letters in Russian now (Пн Вт Ср…).
//  G. "Your island grew" lit the island in a white square, sudden: now a soft round light, no frame.
//  P. A step's push opened What helps and the moment played over it: a moment never shares the screen with a sheet;
//     it steps aside and comes back once the World is clear.
//  T. Turning the globe, the moment jumped in: it never starts under her finger, only after a few calm seconds.
//  H. What helps: the framed card ran into the next one: more room, the frame inside the card.
// Run from marketing/tools:  MEMAP_URL=http://localhost:8087/ node aurora-tests/test-r199-phone-notes.mjs [--shots]
import { chromium } from "playwright-core";
import { mkdirSync } from "fs";
const URL = process.env.MEMAP_URL ?? "http://localhost:8087/";
const SHOTS = process.argv.includes("--shots");
const D = `./aurora-tests/work/r199`; mkdirSync(D, { recursive: true });
const b = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });
const errs = [], out = {}, fails = [];
const ok = (name, cond, info = "") => { out[name] = cond ? "ok" : `FAIL ${typeof info === "string" ? info : JSON.stringify(info)}`.slice(0, 700); if (!cond) fails.push(name); };

// as r197: Me grows to stage 3 with today's answers, the rest of the day answered too, the tours seen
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
      memap_language_chosen: "true", memap_language: lang, memap_theme: "aurora-light", memap_first_link_seen: "before", memap_tips_seen: JSON.stringify(["any-order", "block:world", "block:helps"]),
      memap_ab_onb: "A", memap_discover_seen: JSON.stringify({ tour: iso(1) }) };
    for (const [k, v] of Object.entries(set)) localStorage.setItem(k, v);
  }, lang);
  await p.reload(); await p.waitForTimeout(2600);
};
// two running tries on two islands (the push opens one of them)
const startTries = (p, lang) => p.evaluate(async (lang) => {
  const i18n = (await import("/src/lib/i18n.ts")).default; await i18n.changeLanguage(lang);
  const ex = await import("/src/lib/experiments.ts"), isl = await import("/src/lib/islands.ts");
  const T = JSON.parse(localStorage.getItem("memap_trackers")); const used = new Set(), ids = [];
  for (const idea of ["threeLines", "breathe"]) {
    const t = T.find((x) => !x.archived && !used.has(isl.islandOf(x)) && isl.islandOf(x) !== "me"); used.add(isl.islandOf(t));
    ids.push((await ex.startExperiment(isl.islandOf(t), i18n.t(`experiment.idea.${idea}.change`), i18n.t(`experiment.idea.${idea}.q`))).id);
  }
  return ids;
}, lang);
const ctxFor = (lang) => b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: lang === "ru" ? "ru-RU" : "en-US" });
// what is on screen: the moment (and its card), any other sheet
const SCREEN = () => {
  const tour = document.querySelector(".tour");
  const other = [...document.querySelectorAll('[role="dialog"]')].some((d) => !d.closest(".tour"));
  return { moment: !!tour, card: !!document.querySelector(".tour .tour-card:not(.is-moving)"), sheet: other };
};

for (const lang of ["ru", "en"]) {
  // ---------- N. the step's pushes ----------
  {
    const ctx = await ctxFor(lang); const p = await ctx.newPage(); p.on("pageerror", (e) => errs.push(`${lang}: ${e.message}`));
    await seed(p, lang);
    const r = await p.evaluate(async (lang) => {
      const i18n = (await import("/src/lib/i18n.ts")).default; await i18n.changeLanguage(lang);
      const ex = await import("/src/lib/experiments.ts"), isl = await import("/src/lib/islands.ts"), N = await import("/src/lib/notifications.ts");
      const T = JSON.parse(localStorage.getItem("memap_trackers")); const t = T.find((x) => !x.archived && isl.islandOf(x) !== "me");
      await ex.startExperiment(isl.islandOf(t), i18n.t("experiment.idea.threeLines.change"), i18n.t("experiment.idea.threeLines.q"));
      const all = JSON.parse(localStorage.getItem("memap_experiments")); for (const x of all) x.remind = "23:58"; localStorage.setItem("memap_experiments", JSON.stringify(all));
      const pushes = N.tryPlan([], new Set());
      const g = (n) => i18n.t("notifications.try.goal", { count: n });
      return { pushes: pushes.map((x) => ({ title: x.title, body: x.body, v: x.extra?.variant })), goal: [g(1), g(3), g(5)],
        check: [i18n.t("notifications.checkTitle"), i18n.t("notifications.checkBody")], step: i18n.t("experiment.idea.threeLines.change") };
    }, lang);
    out[`${lang} N: pushes`] = r.pushes.slice(0, 6).map((x) => `${x.v}: ${x.title} | ${x.body}`);
    ok(`${lang} N: a push for each day of the test`, r.pushes.length >= 12, r.pushes.length);
    ok(`${lang} N: no "even a no tonight helps"`, !r.pushes.some((x) => /Даже «нет»|Even a “no”|картина яснее|picture clearer/.test(x.body)), r.pushes.map((x) => x.body));
    ok(`${lang} N: the between days say the day of the test`, r.pushes.filter((x) => /^mid/.test(x.v)).every((x) => (lang === "ru" ? /День \d+ из 14\./ : /Day \d+ of 14\./).test(x.body)), r.pushes.filter((x) => /^mid/.test(x.v)).map((x) => x.body));
    ok(`${lang} N: "asks in the evening" says "if you did it"`, r.pushes.filter((x) => /mid3|start/.test(x.v)).every((x) => (lang === "ru" ? /спросит, получилось ли/ : /ask if you did it/).test(x.body)), r.pushes.filter((x) => /mid3|start/.test(x.v)).map((x) => x.body));
    out[`${lang} N: goal`] = r.goal; out[`${lang} N: evening check`] = r.check;
    ok(`${lang} N: the weekly goal counts right`, lang === "ru" ? /1 раз в/.test(r.goal[0]) && /3 раза в/.test(r.goal[1]) && /5 раз в/.test(r.goal[2]) : /once a week/.test(r.goal[0]) && /3 times/.test(r.goal[1]), r.goal);
    // ---------- W. the week strip ----------
    // since v201 each cell is the weekday over its date: the first line is the weekday
    const letters = await p.evaluate(() => [...document.querySelectorAll("[data-week-strip] [data-strip-cell]")].map((c) => c.querySelector("span")?.textContent.trim()));
    out[`${lang} W: week strip`] = letters.join(" ");
    ok(`${lang} W: the week strip has seven days`, letters.length === 7, letters);
    ok(`${lang} W: days read whole (Пн Вт… in Russian)`, lang === "ru" ? letters.every((l) => /^(Пн|Вт|Ср|Чт|Пт|Сб|Вс)$/.test(l)) : letters.every((l) => /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun)$/.test(l)), letters);
    if (SHOTS) await p.screenshot({ path: `${D}/${lang}-week-strip.png`, clip: { x: 0, y: 0, width: 390, height: 260 } });
    await ctx.close();
  }
  // ---------- G. the moment's look: a soft light, no frame ----------
  {
    const ctx = await ctxFor(lang); const p = await ctx.newPage(); p.on("pageerror", (e) => errs.push(`${lang}: ${e.message}`));
    await seed(p, lang);
    await p.locator("button.path-start").filter({ hasText: lang === "ru" ? /^Смотреть$/ : /^See it$/ }).first().click();
    await p.waitForTimeout(3000);
    const look = await p.evaluate(() => ({ card: !!document.querySelector(".tour .tour-card"), frame: !!document.querySelector(".tour-ring"),
      soft: !!document.querySelector(".tour mask ellipse[filter]"), square: !!document.querySelector(".tour mask rect.tour-cut") }));
    ok(`${lang} G: the moment plays from "See it"`, look.card, look);
    ok(`${lang} G: a soft round light, no white frame`, look.soft && !look.frame && !look.square, look);
    if (SHOTS) await p.screenshot({ path: `${D}/${lang}-grow-soft.png` });
    await ctx.close();
  }
  // ---------- P. a step's push: What helps opens, the moment never over it ----------
  {
    const ctx = await ctxFor(lang); const p = await ctx.newPage(); p.on("pageerror", (e) => errs.push(`${lang}: ${e.message}`));
    await seed(p, lang);
    const ids = await startTries(p, lang);
    // what App.tsx does on a tapped push of a test (kind "test"): the World, then its card in What helps
    await p.evaluate((id) => {
      window.dispatchEvent(new CustomEvent("memap-switch-tab", { detail: { tab: "patterns" } }));
      window.setTimeout(() => window.dispatchEvent(new CustomEvent("memap-open-helps", { detail: { id } })), 400);
    }, ids[0]);
    const seen = [];
    for (let i = 0; i < 60; i++) { seen.push(await p.evaluate(SCREEN)); await p.waitForTimeout(100); }
    ok(`${lang} P: What helps opens from the push`, seen.some((s) => s.sheet), seen.slice(-3));
    ok(`${lang} P: never the moment and a sheet together`, !seen.some((s) => s.moment && s.sheet), seen.filter((s) => s.moment && s.sheet).length);
    if (SHOTS) await p.screenshot({ path: `${D}/${lang}-push-helps.png` });
    // the sheets closed (still on the World): the moment comes back on a clear World
    for (let i = 0; i < 4; i++) { if (!(await p.evaluate(() => [...document.querySelectorAll('[role="dialog"]')].some((d) => !d.closest(".tour"))))) break; await p.keyboard.press("Escape"); await p.waitForTimeout(500); }
    let back = null;
    for (let i = 0; i < 40; i++) { const s = await p.evaluate(SCREEN); if (s.moment && s.sheet) { back = { bad: s }; break; } if (s.card) { back = s; break; } await p.waitForTimeout(250); }
    ok(`${lang} P: after the sheets, the moment plays on a clear World`, back && back.card && !back.sheet, back);
    if (SHOTS) await p.screenshot({ path: `${D}/${lang}-push-after.png` });
    await ctx.close();
  }
  // ---------- T. her finger on the globe: no moment until it is calm ----------
  {
    const ctx = await ctxFor(lang); const p = await ctx.newPage(); p.on("pageerror", (e) => errs.push(`${lang}: ${e.message}`));
    await seed(p, lang);
    await p.evaluate(() => window.dispatchEvent(new CustomEvent("memap-switch-tab", { detail: { tab: "patterns" } })));
    await p.waitForTimeout(250);
    await p.mouse.move(195, 560); await p.mouse.down();
    const during = [];
    for (let i = 0; i < 14; i++) { await p.mouse.move(195 + (i % 2 ? 30 : -30), 560 + i); during.push(await p.evaluate(SCREEN)); await p.waitForTimeout(250); }
    await p.mouse.up();
    const t0 = Date.now(); let at = null;
    for (let i = 0; i < 40; i++) { const s = await p.evaluate(SCREEN); if (s.moment) { at = Date.now() - t0; break; } await p.waitForTimeout(200); }
    ok(`${lang} T: no moment while her finger is on the globe`, !during.some((s) => s.moment), during.filter((s) => s.moment).length);
    ok(`${lang} T: it starts only after a few calm seconds`, at !== null && at >= 2000, at);
    out[`${lang} T: started after release, ms`] = at;
    await ctx.close();
  }
  // ---------- H. What helps: room between the cards, the frame inside ----------
  {
    const ctx = await ctxFor(lang); const p = await ctx.newPage(); p.on("pageerror", (e) => errs.push(`${lang}: ${e.message}`));
    await seed(p, lang);
    await startTries(p, lang);
    await p.evaluate(async () => { const G = await import("/src/lib/growMoment.ts"); G.markGrowSeen("me", 2); G.markGrowSeen("me", 3); G.markGrowSeen("me", 4); });
    await p.evaluate(() => window.dispatchEvent(new CustomEvent("memap-switch-tab", { detail: { tab: "patterns" } }))); await p.waitForTimeout(1200);
    await p.evaluate(() => window.dispatchEvent(new CustomEvent("memap-open-helps", { detail: {} }))); await p.waitForTimeout(1500);
    const r = await p.evaluate(() => {
      const rows = [...document.querySelectorAll("[data-try-row]")].map((e) => e.getBoundingClientRect());
      const gaps = rows.slice(1).map((r, i) => Math.round(r.top - rows[i].bottom));
      const probe = document.createElement("div"); probe.className = "surface pick-on"; document.body.appendChild(probe);
      const ring = getComputedStyle(probe).boxShadow; probe.remove();
      document.querySelectorAll("[data-try-row]")[0]?.classList.add("pick-on");
      return { gaps, inset: /inset/.test(ring) };
    });
    ok(`${lang} H: at least 12 px between the cards`, r.gaps.length >= 1 && r.gaps.every((g) => g >= 12), r.gaps);
    ok(`${lang} H: a picked card's frame sits inside it`, r.inset, r);
    if (SHOTS) await p.screenshot({ path: `${D}/${lang}-helps.png` });
    await ctx.close();
  }
}

await b.close();
console.log(JSON.stringify(out, null, 1));
console.log("fails", JSON.stringify(fails), "errs", JSON.stringify(errs));
process.exit(fails.length || errs.length ? 1 : 0);
