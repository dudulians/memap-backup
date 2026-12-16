// Was/became pictures for v216 (earlier days, her note on the 2.0.3 TestFlight build, Dec 16 2026).
// "Was" is the real v214 app: its built files (npx vite build --base ./ from tag one-system/v214) served here on 8214;
// "became" is the wt-icloud dev server (8087). The same person on both: began today (a Wednesday in the shots), five
// questions. Writes marketing/aurora-light-ux/earlier-days-was-became.png and the single shots in work/earlier-days/board/.
// Run from marketing/tools:  V214_DIST=<path to the v214 dist> node aurora-tests/make-r216-boards.mjs
import { chromium } from "playwright-core";
import { createServer } from "node:http";
import { mkdirSync, readFileSync, existsSync, statSync } from "node:fs";
import { extname, join } from "node:path";
const DIST = process.env.V214_DIST;
if (!DIST || !existsSync(join(DIST, "index.html"))) { console.error("set V214_DIST to the v214 build folder"); process.exit(1); }
const D = "aurora-tests/work/earlier-days/board"; mkdirSync(D, { recursive: true });
const NOW = "http://localhost:8087/";
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".webp": "image/webp", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".json": "application/json", ".woff2": "font/woff2", ".mp3": "audio/mpeg", ".wav": "audio/wav" };
const srv = createServer((req, res) => {
  let f = join(DIST, decodeURIComponent(req.url.split("?")[0]));
  if (!existsSync(f) || statSync(f).isDirectory()) f = join(DIST, "index.html");
  res.writeHead(200, { "content-type": types[extname(f)] ?? "application/octet-stream" }); res.end(readFileSync(f));
}).listen(8214);
const WAS = "http://localhost:8214/";
const b = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });
const wait = (p, ms) => p.waitForTimeout(ms);
const page = async () => {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const p = await ctx.newPage();
  await (await ctx.newCDPSession(p)).send("Emulation.setSafeAreaInsetsOverride", { insets: { top: 62, bottom: 34, left: 0, right: 0 } });
  return { ctx, p };
};

// the person, made once by the app's own code, then copied to both
const { ctx: c0, p: p0 } = await page();
await p0.goto(NOW); await wait(p0, 900);
const store = await p0.evaluate(async () => {
  localStorage.clear();
  const today = new Date(); const t = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  const set = { memap_ab_onb: "A", memap_ui: "new", memap_theme: "aurora-light", memap_language: "en", memap_language_chosen: "1",
    memap_tour_seen: "true", memap_tour_completed: "1", memap_tour_world: "1", memap_first_link_seen: "before", memap_remind_asked: "1",
    memap_examples_seen: JSON.stringify(["link", "month", "rule", "test", "chart", "chart-one"]), memap_tips_seen: JSON.stringify(["any-order", "old-look", "report"]),
    memap_first_day_pick: "tonight", memap_path_start: t };
  for (const [k, v] of Object.entries(set)) localStorage.setItem(k, v);
  const g = await import("/src/lib/demoDataGenerator.ts"), st = await import("/src/lib/storage.ts"), dz = await import("/src/lib/doors.ts");
  localStorage.setItem("memap_discover_seen", JSON.stringify({ tour: dz.daysAgoIso(1) }));
  await st.saveTrackers(g.generateDemoData("work-home").newTrackers.slice(0, 5)); await st.saveEntries([]);
  return Object.fromEntries(Object.keys(localStorage).map((k) => [k, localStorage.getItem(k)]));
});
await c0.close();
const load = async (url) => {
  const { ctx, p } = await page();
  await p.goto(url); await wait(p, 900);
  await p.evaluate((s) => { localStorage.clear(); for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); }, store);
  await p.reload(); await p.waitForSelector("[data-strip-cell]", { timeout: 20000 }); await wait(p, 2200);
  return { ctx, p };
};
const TOP = { x: 0, y: 0, width: 390, height: 560 };

// was: Today on v214
{ const { ctx, p } = await load(WAS); await p.screenshot({ path: `${D}/was-today.png`, clip: TOP }); await ctx.close(); }
// became: Today, the Earlier days page with a paper month, one day of it
{
  const { ctx, p } = await load(NOW);
  await p.screenshot({ path: `${D}/now-today.png`, clip: TOP });
  // a paper diary: most days of last month, as the day sheet saves them
  await p.evaluate(async () => {
    const st = await import("/src/lib/storage.ts"), ed = await import("/src/lib/earlierDays.ts");
    const [t] = await Promise.all([st.getTrackers()]);
    const now = new Date(), es = [];
    const m = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    for (let d = 2; d <= 26; d++) {
      if (d % 6 === 0) continue;
      const day = new Date(m.getFullYear(), m.getMonth(), d);
      const iso = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;
      ed.noteEarlierDay(iso, false);
      t.forEach((tr, i) => es.push({ id: crypto.randomUUID(), trackerId: tr.id, date: iso, value: (d + i) % 3 === 0 }));
    }
    await st.saveEntries(es);
  });
  await p.reload(); await p.waitForSelector("[data-earlier-open]", { timeout: 20000 }); await wait(p, 1800);
  await p.evaluate(() => document.querySelector("main")?.scrollTo(0, 0)); await wait(p, 500);
  await p.screenshot({ path: `${D}/now-today-with-days.png`, clip: TOP });
  await p.click("[data-earlier-open]"); await wait(p, 900);
  await p.click("[data-earlier-prev]"); await wait(p, 500);
  await p.screenshot({ path: `${D}/now-page.png` });
  const free = await p.evaluate(() => [...document.querySelectorAll("[data-earlier-day]")].map((el) => el.getAttribute("data-earlier-day")).find((d) => +d.slice(8) === 27));
  await p.click(`[data-earlier-day="${free}"]`); await wait(p, 900);
  // two answered, the rest still to tap: the moment of copying a notebook
  const groups = await (await p.evaluateHandle(() => [...document.querySelectorAll("[role=dialog]")].pop())).asElement().$$(".seg[role=group]");
  for (let i = 0; i < 2; i++) { const bt = await groups[i].$$("button"); await bt[i].click(); await wait(p, 200); }
  await wait(p, 500);
  await p.screenshot({ path: `${D}/now-day.png` });
  await ctx.close();
}
srv.close();

// the board
const img = (f) => `data:image/png;base64,${readFileSync(`${D}/${f}`).toString("base64")}`;
const { ctx: cb, p: pb } = await (async () => { const ctx = await b.newContext({ viewport: { width: 1500, height: 1000 }, deviceScaleFactor: 1 }); return { ctx, p: await ctx.newPage() }; })();
await pb.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>
  body { margin: 0; background: #F3F5F8; font-family: Manrope, Inter, "Segoe UI", sans-serif; color: #1F2633; }
  .wrap { padding: 44px 52px 48px; }
  h1 { font-size: 34px; margin: 0 0 6px; letter-spacing: -0.02em; }
  .sub { font-size: 19px; color: #5B6577; margin: 0 0 30px; }
  .row { display: flex; gap: 28px; align-items: flex-start; margin-bottom: 34px; }
  .card { background: #fff; border-radius: 26px; padding: 18px 18px 20px; box-shadow: 0 18px 40px -26px rgba(20,40,90,.35); }
  .tag { display: inline-block; font-size: 15px; font-weight: 800; letter-spacing: .06em; text-transform: uppercase; padding: 5px 12px; border-radius: 999px; margin-bottom: 12px; }
  .was { background: #EEF0F4; color: #6A7385; } .now { background: #DDF3EE; color: #1E8270; }
  .shot { display: block; border-radius: 18px; }
  .cap { font-size: 18px; line-height: 1.4; margin: 14px 4px 0; max-width: 380px; }
  .arrow { align-self: center; font-size: 44px; color: #9AA3B2; }
  .rules { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 22px; }
  .rule h3 { font-size: 20px; margin: 0 0 8px; } .rule p { font-size: 17px; line-height: 1.45; margin: 0; color: #3A4354; }
</style></head><body><div class="wrap">
  <h1>Дни до старта — v216</h1>
  <p class="sub">Новый человек начал в среду. Понедельник и вторник — до старта, а у кого-то позади месяцы записей на бумаге.</p>
  <div class="row">
    <div class="card"><span class="tag was">Было</span><img class="shot" src="${img("was-today.png")}" width="380"><p class="cap">Пн и Вт бледные и не нажимаются. Раньше старта никак не попасть.</p></div>
    <div class="arrow">→</div>
    <div class="card"><span class="tag now">Стало</span><img class="shot" src="${img("now-today.png")}" width="380"><p class="cap">Пн и Вт обычные, по нажатию открываются вопросы дня. Над путём — «Add earlier days».</p></div>
    <div class="card"><span class="tag now">Стало · с записями</span><img class="shot" src="${img("now-today-with-days.png")}" width="380"><p class="cap">Когда дни добавлены, кнопка их называет: «21 days before your start».</p></div>
  </div>
  <div class="row">
    <div class="card"><span class="tag now">Стало · страница</span><img class="shot" src="${img("now-page.png")}" width="300"><p class="cap" style="max-width:300px">Месяц с днями недели, назад до года до старта. Золотые — дни с ответами.</p></div>
    <div class="card"><span class="tag now">Стало · один день</span><img class="shot" src="${img("now-day.png")}" width="300"><p class="cap" style="max-width:300px">Все вопросы дня сразу. «Next day» — следующий день тетради, у старта — «Done».</p></div>
    <div class="card" style="flex:1"><span class="tag now">Как считаются</span>
      <div class="rules" style="grid-template-columns:1fr">
        <div class="rule"><h3>Идут в дело</h3><p>Связи, «Мои дни», графики, «Когда действовать», отчёт о днях, острова. С бумажной историей первые связи могут появиться в первый же день.</p></div>
        <div class="rule"><h3>Не ломают</h3><p>Недели пути и недельные отчёты считаются от старта: Week 1 остаётся Week 1, отчётов за прошлое не появляется. Огонёк серии не растёт от бумажных дней. «День 3 из 14» у проб — как был.</p></div>
        <div class="rule"><h3>iCloud</h3><p>Ответы этих дней и их пометка переезжают на другой телефон вместе с остальными.</p></div>
      </div>
    </div>
  </div>
</div></body></html>`);
await wait(pb, 500);
mkdirSync("../aurora-light-ux", { recursive: true });
await pb.screenshot({ path: "../aurora-light-ux/earlier-days-was-became.png", fullPage: true });
await cb.close(); await b.close();
console.log("board: marketing/aurora-light-ux/earlier-days-was-became.png");
