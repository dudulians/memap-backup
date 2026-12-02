// Dec 2 2026: the upgrade tiles said "5 дней" for an old user who has had MeMap 3 months and answered on 5 days.
// Now: "3 месяца с MeMap" on the invite and the old-user tour, "Позади 5 дней с ответами" on the path. Short phone, ru + en.
import { chromium } from "playwright-core";
const D = "./aurora-tests/work";
const b = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });
const out = {};
const flat = (s) => s.replace(/\n+/g, " | ");
for (const lang of ["ru", "en"]) {
  const ctx = await b.newContext({ viewport: { width: 375, height: 640 }, deviceScaleFactor: 2, hasTouch: true });
  await ctx.route(/^https?:\/\/(?!localhost)/, (r) => r.abort());
  const p = await ctx.newPage();
  const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.goto("http://localhost:8080/"); await p.waitForTimeout(800);
  await p.evaluate(async (lang) => {
    const iso = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
    localStorage.clear();
    localStorage.setItem("memap_language", lang); localStorage.setItem("memap_language_chosen", "true");
    localStorage.setItem("memap_tour_seen", "true"); localStorage.setItem("memap_ui", "classic");
    const dz = await import("/src/lib/doors.ts");
    const ids = await dz.ensureTemplates(["felt-stressed", "slept-enough", "worked-overtime", "exercised"]);
    // 5 answered days spread over ~3 months
    const E = []; for (const n of [95, 70, 40, 20, 6]) for (const id of ids) E.push({ id: `e-${id}-${n}`, trackerId: id, date: iso(n), value: n % 2 === 0, createdAt: new Date().toISOString() });
    localStorage.setItem("memap_entries", JSON.stringify(E));
  }, lang);
  await p.reload(); await p.waitForTimeout(3500);
  out[lang + "-invite"] = flat(await p.locator('[role="dialog"]').last().innerText().catch(() => "no invite"));
  await p.screenshot({ path: `${D}/r191-invite-${lang}.png` });

  // the new look with the old-user tour
  await p.evaluate(() => { localStorage.setItem("memap_ui", "new"); localStorage.setItem("memap_old_tour", "1"); localStorage.setItem("memap_upgrade_invite", "done"); });
  await p.reload(); await p.waitForTimeout(3500);
  const dlgText = () => p.evaluate(() => [...document.querySelectorAll('[role="dialog"]')].map((d) => d.innerText).join(" || "));
  out[lang + "-tour0"] = flat(await dlgText()).slice(0, 220);
  await p.screenshot({ path: `${D}/r191-tour0-${lang}.png` });
  for (let i = 0; i < 4; i++) {
    const txt = await dlgText();
    if (/Позади|so far/.test(txt)) { out[lang + "-tourPath"] = flat(txt).slice(0, 220); await p.screenshot({ path: `${D}/r191-tourpath-${lang}.png` }); break; }
    const nx = p.locator('[role="dialog"] .press3d').last();
    if (!(await nx.count())) break;
    await nx.click(); await p.waitForTimeout(1200);
  }
  out[lang + "-errs"] = errs;
  await ctx.close();
}
console.log(JSON.stringify(out, null, 1));
await b.close();
