// r206 (Dec 14 2026, while looking at why one new person in five leaves on Welcome): on small iPhones the main button
// of the first onboarding screens sat below the edge of the screen (Welcome: SE 98px, mini 17px; "What MeMap will
// show you": mini 82px, a 12–14 in Russian 5px). Now the Welcome globe gives way on a short screen and the value
// screens keep the button at the bottom while only the list scrolls.
//  S. Every screen from Welcome to "Start with yesterday": the main button is on screen without scrolling, on an SE,
//     a mini and a 12–14, English and Russian, with the phones' real safe areas (the browser has none).
//  G. The Welcome globe keeps its full size where it fits (a 16 Pro Max) and stays a globe on an SE (at least 150px).
// Run from marketing/tools:  MEMAP_URL=http://localhost:8087/ node aurora-tests/test-r206-onboarding-small-phones.mjs
import { chromium } from "playwright-core";
import { mkdirSync } from "fs";
const URL = process.env.MEMAP_URL ?? "http://localhost:8087/";
const D = "./aurora-tests/work/r206"; mkdirSync(D, { recursive: true });
const b = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });
const fails = [], out = {}, errs = [];
const check = (name, ok, info) => { out[name] = ok ? "ok" : `FAIL ${info ?? ""}`; if (!ok) fails.push(name); };
// name, width, height, safe area top, bottom
const PHONES = [["SE", 375, 667, 20, 0], ["mini", 375, 812, 50, 34], ["12-14", 390, 844, 47, 34], ["16 Pro Max", 440, 956, 62, 34]];
const open = async ([name, w, h, top, bot], lang) => {
  const ru = lang === "ru";
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, locale: ru ? "ru-RU" : "en-US", timezoneId: ru ? "Europe/Moscow" : "America/New_York", hasTouch: true, isMobile: true });
  await ctx.addInitScript(([top, bot]) => { document.addEventListener("DOMContentLoaded", () => { const s = document.createElement("style"); s.textContent = `.pt-safe{padding-top:${top}px!important}.pb-safe{padding-bottom:${bot}px!important}`; document.head.appendChild(s); }); }, [top, bot]);
  const p = await ctx.newPage(); p.on("pageerror", (e) => errs.push(`${name} ${lang}: ${e.message}`));
  await p.goto(URL); await p.waitForTimeout(2500);
  return { ctx, p };
};
// the onboarding's own main button (not the app's behind it, not the one in the day sheet); how far below the edge
const mainCut = (p, bot) => p.evaluate((bot) => {
  const onb = document.querySelector(".onb"); if (!onb) return null;
  const btn = [...onb.querySelectorAll("button.raised-btn")].filter((x) => x.offsetParent && !x.closest("[role=dialog]")).pop();
  if (!btn) return null;
  const r = btn.getBoundingClientRect();
  return { label: btn.innerText.trim(), cut: Math.round(r.bottom - (innerHeight - bot)) };
}, bot);
const T = { en: { start: /^Get started/, cont: /^Continue/, tone: /keeps bothering/, topic: /^Health/, end: /^Start with yesterday|^Start tonight|^Start/ },
  ru: { start: /^Начать/, cont: /^Продолжить|^Дальше/, tone: /беспоко|покоя|мешает/i, topic: /^Здоровье/, end: /^Начать со вчера|^Начать/ } };

for (const lang of ["en", "ru"]) {
  for (const phone of PHONES.slice(0, 3)) {
    const [name, , , , bot] = phone;
    const { ctx, p } = await open(phone, lang);
    const t = T[lang];
    try {
      const steps = [];
      let m = await mainCut(p, bot); steps.push(["Welcome", m]);
      await p.screenshot({ path: `${D}/${name}-${lang}-welcome.png` });
      await p.locator(".onb button").filter({ hasText: t.start }).last().click({ noWaitAfter: true }); await p.waitForTimeout(1000);
      m = await mainCut(p, bot); steps.push(["What MeMap will show", m]);
      await p.screenshot({ path: `${D}/${name}-${lang}-value.png` });
      await p.locator(".onb button.raised-btn").last().click(); await p.waitForTimeout(1000);
      await p.locator(".onb button").filter({ hasText: t.tone }).first().click(); await p.waitForTimeout(1000);
      await p.locator(".onb button").filter({ hasText: t.topic }).first().click(); await p.waitForTimeout(600);
      await p.locator(".onb button[aria-pressed='false']").first().click(); await p.waitForTimeout(500);
      m = await mainCut(p, bot); steps.push(["Topics", m]);
      await p.locator(".onb button.raised-btn").last().click(); await p.waitForTimeout(1300);
      m = await mainCut(p, bot); steps.push(["Your topic", m]);
      await p.screenshot({ path: `${D}/${name}-${lang}-topic.png` });
      for (const [screen, r] of steps) check(`S ${lang} ${name}: ${screen} — the button is on screen`, r && r.cut <= 0, r ? `"${r.label}" ${r.cut}px below the edge` : "no button");
    } catch (e) { errs.push(`${name} ${lang}: ${e.message.split("\n")[0]}`); fails.push(`S ${lang} ${name}: walk`); }
    await ctx.close();
  }
}
// G: the globe's height on Welcome
const globeH = async (phone) => { const { ctx, p } = await open(phone, "en"); const h = await p.evaluate(() => { const g = document.querySelector(".onb [aria-hidden='true'].relative.-mx-5"); return g ? Math.round(g.getBoundingClientRect().height) : null; }); await ctx.close(); return h; };
const big = await globeH(PHONES[3]), small = await globeH(PHONES[0]);
check("G the globe keeps 300px on a 16 Pro Max", big === 300, `${big}px`);
check("G the globe gives way on an SE but stays a globe (150–299px)", small >= 150 && small < 300, `${small}px`);
console.log(JSON.stringify({ fails, errs, out }, null, 1));
await b.close();
process.exit(fails.length || errs.length ? 1 : 0);
