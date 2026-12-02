// Crash report, Dec 2 2026: the guess was about a work question, her pick "stress", then Check → error screen.
// Each work topic; picks the stress option (else every option); also tries Continue and a reload after.
import { chromium } from "playwright-core";
const D = "./aurora-tests/work";
const LANG = process.env.LANG_UI || "ru";
const DOORS = (process.env.DOORS || "overtime,boss,burnout,noWork,quit").split(",");
const b = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true });
await ctx.route(/^https?:\/\/(?!localhost)/, (r) => r.abort());
const p = await ctx.newPage();
let errs = []; p.on("pageerror", (e) => errs.push(e.message + " @ " + (e.stack || "").split("\n").slice(1, 5).join(" | ")));
p.on("console", (m) => { if (m.type() === "error") errs.push("console: " + m.text().slice(0, 600)); });
const seed = async (door, days) => {
  await p.goto("http://localhost:8080/"); await p.waitForTimeout(800);
  const r = await p.evaluate(async ({ door, days, LANG }) => {
    const iso = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
    localStorage.clear();
    localStorage.setItem("memap_language", LANG); localStorage.setItem("memap_language_chosen", "true");
    localStorage.setItem("memap_ui", "new"); localStorage.setItem("memap_tour_seen", "true"); localStorage.setItem("memap_avatar", "08_fox");
    const dz = await import("/src/lib/doors.ts");
    const d = dz.getDoor(door);
    const ids = await dz.ensureTemplates([d.mainTemplateId, ...d.contextTemplateIds]);
    const E = [];
    for (let n = days; n >= 1; n--) for (const id of ids) E.push({ id: `e-${id}-${n}`, trackerId: id, date: iso(n), value: id === ids[0] ? true : Math.random() < 0.5, createdAt: new Date().toISOString() });
    localStorage.setItem("memap_entries", JSON.stringify(E));
    localStorage.setItem("memap_door", JSON.stringify({ id: door, trackerId: ids[0], contextTrackerIds: ids.slice(1), startedAt: iso(days) }));
    localStorage.setItem("memap_path_start", iso(days));
    return d.mainTemplateId;
  }, { door, days, LANG });
  await p.reload(); await p.waitForTimeout(2300);
  return r;
};
const modal = () => p.evaluate(() => (document.querySelector('[aria-modal="true"]')?.innerText || "").split("\n").filter(Boolean).join(" | "));
const boundary = () => p.evaluate(() => /Что-то пошло не так|Something went wrong/.test(document.body.innerText));
const openGame = async () => {
  const node = p.getByRole("button", { name: LANG === "ru" ? "Угадай причину" : "Guess the cause" }).first();
  if (!(await node.count())) return false;
  await node.click(); await p.waitForTimeout(600);
  await p.locator(".path-bubble button").last().click(); await p.waitForTimeout(900);
  return true;
};
const out = [];
for (const door of DOORS) for (const days of [4]) {
  const main = await seed(door, days);
  if (!(await openGame())) { out.push({ door, main, noGame: true }); continue; }
  const ask = await modal();
  const names = await p.locator('[aria-modal="true"] [role="checkbox"]').allInnerTexts();
  const stressAt = names.findIndex((n) => /стресс|stress/i.test(n));
  const tries = stressAt >= 0 ? [stressAt] : names.map((_, i) => i);
  for (const i of tries) {
    await seed(door, days); errs = [];
    await openGame();
    await p.locator('[aria-modal="true"] [role="checkbox"]').nth(i).click(); await p.waitForTimeout(200);
    await p.locator('[aria-modal="true"] .press3d').first().click(); await p.waitForTimeout(1500);
    let step = (await boundary()) ? "ERROR after Check" : "noted";
    if (!(await boundary())) { await p.locator('[aria-modal="true"] .press3d').first().click(); await p.waitForTimeout(1500); if (await boundary()) step = "ERROR after Continue"; }
    let reload = "";
    if (await boundary()) { await p.screenshot({ path: `${D}/r191-${door}-${i}.png` }); await p.reload(); await p.waitForTimeout(2500); reload = (await boundary()) ? "still ERROR after reload" : "ok after reload"; }
    out.push({ door, main, pick: names[i].replace(/\n/g, " "), step, reload, errs: errs.slice(0, 4) });
  }
  out.push({ door, ask: ask.slice(0, 300) });
}
console.log(JSON.stringify(out, null, 1));
await b.close();
