// A crash hunt, Dec 2 2026 (after the v178–v190 Today crash nobody caught: it needed a "tip" step on the path,
// which only comes on some days, after some steps). Simulated people live with the app day by day: the clock
// moves, they open it in the morning or the evening, answer with Yes/No, follow every step the path offers
// (guess, note, why, tip, report, link…), skip some days, visit World and Notes. Any error screen, page error
// or React crash is logged with a screenshot. Run from marketing/tools:
//   node --input-type=module < aurora-tests/test-sweep-lives.mjs
// Env: PEOPLE=stress,overtime (door ids, or "old" for a 1.7.9 user), DAYS=12, LANG_UI=ru, SEED=1
import { chromium } from "playwright-core";
import fs from "node:fs";
const W = "./aurora-tests/work/sweep";
fs.mkdirSync(W, { recursive: true });
const PEOPLE = (process.env.PEOPLE || "stress,overtime,headache,loneliness,meltdowns,gratitude,quit,together,sweets,old").split(",");
const DAYS = Number(process.env.DAYS || 12);
const LANG = process.env.LANG_UI || "ru";
const START = new Date(2026, 10, 2); // a Monday a month back, so weeks and reports come
let seed = Number(process.env.SEED || 1);
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const log = (o) => { fs.appendFileSync(`${W}/log.jsonl`, JSON.stringify(o) + "\n"); console.log(JSON.stringify(o)); };

const b = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });
const YES = LANG === "ru" ? "Да" : "Yes", NO = LANG === "ru" ? "Нет" : "No";
const GOT_IT = LANG === "ru" ? /^(Понятно|Далее|Хорошо)$/ : /^(Got it|Next|OK)$/;
const GO_ON = LANG === "ru" ? /^(Дальше|Далее|Продолжить|Готово|Понятно)\s*→?$/ : /^(Next|Continue|Done|Got it)\s*→?$/;

for (const who of PEOPLE) {
  const ctx = await b.newContext({ viewport: { width: 375, height: 667 }, deviceScaleFactor: 1, hasTouch: true, locale: LANG === "ru" ? "ru-RU" : "en-US" });
  await ctx.route(/^https?:\/\/(?!localhost)/, (r) => r.abort());
  await ctx.clock.install({ time: new Date(START.getTime() + 14 * 3600e3) }); await ctx.clock.resume();
  const p = await ctx.newPage();
  let errs = [];
  p.on("pageerror", (e) => errs.push("pageerror: " + e.message));
  p.on("console", (m) => { const x = m.text(); if (m.type() === "error" && !/Failed to load resource|net::ERR|Download the React DevTools|Warning: |Not implemented on web/.test(x)) errs.push("console: " + x.slice(0, 300)); });
  p.on("crash", () => errs.push("PAGE CRASH (out of memory?)"));
  const crashed = () => p.evaluate(() => !!document.querySelector('[role="alert"]') && /не открылся|Что-то пошло не так|didn't open|Something went wrong/.test(document.body.innerText)).catch(() => false);
  const shot = async (tag) => { const f = `${W}/${who}-${tag}.png`; await p.screenshot({ path: f }).catch(() => {}); return f; };
  const report = async (day, where) => {
    const bad = await crashed();
    if (bad || errs.length) {
      const f = await shot(`d${day}-${where.replace(/\W+/g, "_")}`);
      log({ who, day, where, crash: bad, errs: [...new Set(errs)].slice(0, 5), shot: f });
    }
    errs = [];
    return bad;
  };

  // day 0: she starts (a topic and its three questions, as onboarding leaves them), or an old 1.7.9 user switches
  await p.goto("http://localhost:8080/"); await p.waitForTimeout(800);
  await p.evaluate(async ({ who, LANG }) => {
    localStorage.clear();
    localStorage.setItem("memap_language", LANG); localStorage.setItem("memap_language_chosen", "true");
    localStorage.setItem("memap_avatar", "08_fox");
    const dz = await import("/src/lib/doors.ts");
    const today = dz.isoLocal(new Date());
    if (who === "old") {
      const ids = await dz.ensureTemplates(["felt-stressed", "slept-enough", "headache", "argued-with-partner", "exercised"]);
      const E = []; for (let n = 60; n >= 1; n -= 1 + (n % 3)) { const d = new Date(); d.setDate(d.getDate() - n); for (const id of ids) E.push({ id: `o-${id}-${n}`, trackerId: id, date: dz.isoLocal(d), value: (n * id.length) % 3 === 0, createdAt: d.toISOString() }); }
      localStorage.setItem("memap_entries", JSON.stringify(E));
      localStorage.setItem("memap_tour_seen", "true"); localStorage.setItem("memap_ui", "new"); localStorage.setItem("memap_old_tour", "1"); localStorage.setItem("memap_upgrade_invite", "done");
    } else {
      const d = dz.getDoor(who);
      const ids = await dz.ensureTemplates([d.mainTemplateId, ...d.contextTemplateIds]);
      localStorage.setItem("memap_entries", "[]");
      localStorage.setItem("memap_door", JSON.stringify({ id: who, trackerId: ids[0], contextTrackerIds: ids.slice(1), startedAt: today }));
      localStorage.setItem("memap_ui", "new"); localStorage.setItem("memap_tour_seen", "true");
    }
  }, { who, LANG });

  for (let day = 0; day < DAYS; day++) {
    if (day > 0 && rnd() < 0.18) { log({ who, day, skipped: true }); continue; } // a missed day
    const visits = day === 0 ? [14] : rnd() < 0.3 ? [9, 21] : [rnd() < 0.5 ? 20 : 22];
    for (const hour of visits) {
      await ctx.clock.setSystemTime(new Date(START.getFullYear(), START.getMonth(), START.getDate() + day, hour, 7));
      errs = [];
      await p.reload().catch(() => {}); await p.waitForTimeout(2600);
      if (await report(day, `open ${hour}h`)) break;
      // follow the path: the bright step's button, whatever it opens, until nothing is left (or 14 steps)
      let steps = 0, lastLabel = "", stuck = 0;
      for (; steps < 14; steps++) {
        // tour cards and tips over the path: read them and go on
        for (let k = 0; k < 6; k++) {
          const tip = p.getByRole("button", { name: GOT_IT }).filter({ visible: true }).last();
          if (!(await tip.count()) || (await p.locator('[aria-modal="true"]').count())) break;
          await tip.click({ timeout: 2000 }).catch(() => {}); await p.waitForTimeout(600);
        }
        // the bright step's "Start" bubble (PathParts StartBubble); none left = the day is done
        const btn = p.locator("button.path-start").filter({ visible: true }).first();
        const open = await p.locator('[aria-modal="true"]').count();
        let label = "";
        if (!open) {
          if (!(await btn.count())) break;
          label = ((await btn.getAttribute("aria-label").catch(() => "")) || "").split(":")[0];
          if (/^(На сегодня всё|Done for today)/.test(label)) break; // the end light: the day is done
          if (label === lastLabel) { stuck++; if (stuck > 1) { log({ who, day, note: `step comes back after its action: ${label}`, shot: await shot(`d${day}-stuck-${steps}`), dom: process.env.DEBUG ? await p.evaluate(() => ({ dialogs: [...document.querySelectorAll("[role=dialog],[aria-modal]")].map((d) => d.tagName + "." + d.className.slice(0, 30) + " vis=" + !!d.offsetParent), adds: [...document.querySelectorAll("button[aria-label]")].map((x) => x.getAttribute("aria-label")).filter((x) => /^Добав/.test(x)).slice(0, 5) })) : undefined }); break; } } else stuck = 0;
          lastLabel = label;
          await btn.click({ timeout: 3000 }).catch(() => {});
          await p.waitForTimeout(800);
          // a bubble card with its own button (the step's card) — press it
          const inCard = p.locator(".path-bubble button").filter({ visible: true }).last();
          if (!(await p.locator('[aria-modal="true"]').count()) && (await inCard.count())) { await inCard.click({ timeout: 2000 }).catch(() => {}); await p.waitForTimeout(800); }
        }
        // whatever opened: answer, tick, type, press on, close
        // add questions until she has 8, like a person settling in; then the sheet is only closed
        let added = await p.evaluate(() => JSON.parse(localStorage.getItem("memap_trackers") || "[]").filter((t) => !t.archived).length >= 8).catch(() => true);
        for (let k = 0; k < 70; k++) {
          if (await crashed()) break;
          const yes = p.getByRole("button", { name: new RegExp(`^${YES}$`) }).last(), no = p.getByRole("button", { name: new RegExp(`^${NO}$`) }).last();
          if ((await yes.count()) && (await yes.isVisible().catch(() => false)) && (await yes.isEnabled().catch(() => false))) {
            await (rnd() < 0.45 ? yes : no).click({ timeout: 2000 }).catch(() => {}); await p.waitForTimeout(420); continue;
          }
          const dlg = p.locator('[aria-modal="true"], [role="dialog"]:not(.path-bubble)').filter({ visible: true }).last();
          // the Add question sheet (not a dialog element): add one library question, once, then close it
          const plus = p.locator(LANG === "ru" ? 'button[aria-label^="Добавить "]:not([aria-label^="Добавить вопрос"])' : 'button[aria-label^="Add "]:not([aria-label^="Add a question"])').filter({ visible: true });
          const nPlus = await plus.count();
          if (nPlus > 0) {
            if (!added) { added = true; await plus.nth(Math.floor(rnd() * Math.min(nPlus, 4))).click({ timeout: 2000 }).catch(() => {}); await p.waitForTimeout(1000); continue; }
            const x = p.locator('button[aria-label="Закрыть"], button[aria-label="Close"]').filter({ visible: true }).last();
            if (await x.count()) { await x.click({ timeout: 2000 }).catch(() => {}); await p.waitForTimeout(600); continue; }
          }
          if (!(await dlg.count())) {
            // full-screen pages that aren't dialogs ("Готово! → Дальше" after the answers)
            const on = p.getByRole("button", { name: GO_ON }).filter({ visible: true }).last();
            if (await on.count()) { await on.click({ timeout: 2000 }).catch(() => {}); await p.waitForTimeout(700); continue; }
            break;
          }
          const box = dlg.locator('[role="checkbox"][aria-checked="false"]');
          if ((await box.count()) && !(await dlg.locator('[role="checkbox"][aria-checked="true"]').count())) { await box.first().click({ timeout: 2000 }).catch(() => {}); await p.waitForTimeout(200); continue; }
          const field = dlg.locator("textarea:visible, input[type=text]:visible, input:not([type]):visible");
          if ((await field.count()) && !(await field.first().inputValue().catch(() => "x"))) { await field.first().fill(LANG === "ru" ? "Длинный день, мало сна" : "Long day, little sleep").catch(() => {}); await p.waitForTimeout(150); continue; }
          const go = dlg.locator(".press3d:enabled, .raised-btn:enabled").last();
          if ((await go.count()) && (await go.isVisible().catch(() => false))) { await go.click({ timeout: 2000 }).catch(() => {}); await p.waitForTimeout(650); continue; }
          await p.keyboard.press("Escape"); await p.waitForTimeout(400);
          if (await p.locator('[aria-modal="true"], [role="dialog"]:not(.path-bubble)').filter({ visible: true }).count()) {
            const x = p.locator('[aria-modal="true"] button[aria-label="Закрыть"], [aria-modal="true"] button[aria-label="Close"], [role="dialog"] button[aria-label="Закрыть"], [role="dialog"] button[aria-label="Close"]').filter({ visible: true }).last();
            if (await x.count()) { await x.click({ timeout: 2000 }).catch(() => {}); await p.waitForTimeout(400); } else break;
          }
        }
        if (await report(day, `step ${steps} ${label} ${hour}h`)) break;
      }
      if (await crashed()) break;
      // around the app: World, a few of its cards, Notes, back to Today
      const tabs = LANG === "ru" ? ["Мир", "Заметки", "Сегодня"] : ["World", "Notes", "Today"];
      for (const tab of tabs) {
        await p.keyboard.press("Escape").catch(() => {});
        await p.getByRole("button", { name: new RegExp(`^${tab}$`) }).last().click({ timeout: 3000 }).catch(() => {});
        await p.waitForTimeout(tab === tabs[0] ? 2500 : 1200);
        if (tab === tabs[0]) {
          const cards = p.locator("main button:visible");
          const n = await cards.count();
          for (let i = 0; i < Math.min(3, n); i++) {
            await cards.nth(Math.floor(rnd() * n)).click({ timeout: 2000 }).catch(() => {}); await p.waitForTimeout(900);
            if (await report(day, `world card ${hour}h`)) break;
            await p.keyboard.press("Escape").catch(() => {}); await p.waitForTimeout(400);
            const back = p.getByRole("button", { name: /Назад|Back|Закрыть|Close/ }).last();
            if (await back.count()) await back.click({ timeout: 1500 }).catch(() => {});
          }
        }
        if (await report(day, `tab ${tab} ${hour}h`)) break;
      }
      if (await crashed()) break;
    }
    const st = await p.evaluate(() => ({ answers: JSON.parse(localStorage.getItem("memap_entries") || "[]").length, questions: JSON.parse(localStorage.getItem("memap_trackers") || "[]").filter((t) => !t.archived).length, hunches: JSON.parse(localStorage.getItem("memap_hunches") || "[]").length })).catch(() => ({}));
    log({ who, day, ...st });
    if (await crashed()) { log({ who, day, stopped: "error screen" }); break; }
  }
  await ctx.close();
}
await b.close();
log({ done: true });
