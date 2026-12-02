// Dec 2 2026, her rule: data is deleted only when she goes to Settings and chooses to start over; after an error she
// writes to us. Checks, ru + en at 375x640:
//  1. a screen that crashes shows "Написать нам", no delete button, and the letter carries version, screen and error;
//  2. an unreadable answers list is kept under memap_entries_unreadable before anything is saved over it.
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

  // 1. a question with a broken shape crashes a screen
  await p.evaluate(async (lang) => {
    localStorage.clear();
    localStorage.setItem("memap_language", lang); localStorage.setItem("memap_language_chosen", "true");
    localStorage.setItem("memap_tour_seen", "true"); localStorage.setItem("memap_ui", "new");
    localStorage.setItem("memap_upgrade_invite", "done");
    const dz = await import("/src/lib/doors.ts");
    await dz.ensureTemplates(["felt-stressed", "slept-enough"]);
    const T = JSON.parse(localStorage.getItem("memap_trackers"));
    T.push({ id: "broken", title: null, createdAt: new Date().toISOString() });
    localStorage.setItem("memap_trackers", JSON.stringify(T));
  }, lang);
  await p.addInitScript(() => { window.__opened = []; window.open = (u) => { window.__opened.push(String(u)); return null; }; });
  await p.reload(); await p.waitForTimeout(3500);
  // walk the tabs until one shows the error screen
  let alert = await p.locator('[role="alert"]').count();
  for (const tab of await p.locator("nav button, [role=tab]").all()) {
    if (alert) break;
    await tab.click().catch(() => {}); await p.waitForTimeout(1200);
    alert = await p.locator('[role="alert"]').count();
  }
  out[lang + "-errorScreen"] = alert ? flat(await p.locator('[role="alert"]').first().innerText()) : "no error screen (the broken question did not crash anything)";
  await p.screenshot({ path: `${D}/r192-error-${lang}.png` });
  if (alert) {
    const txt = await p.locator('[role="alert"]').first().innerText();
    // no delete button, and no word about deleting at all (her note: it plants the thought)
    out[lang + "-noDelete"] = !/удал|сброс|reset|delet/i.test(txt);
    await p.locator('[role="alert"] button', { hasText: lang === "ru" ? "Написать нам" : "Write to us" }).click();
    const opened = await p.evaluate(() => window.__opened);
    out[lang + "-letter"] = opened.map((u) => decodeURIComponent(u)).join(" || ");
  }

  // 2. unreadable answers are kept before a save
  await p.evaluate(async () => {
    localStorage.setItem("memap_trackers", "[]");
    localStorage.setItem("memap_entries", "{broken");
    const st = await import("/src/lib/storage.ts");
    const list = await st.getEntries();
    await st.saveEntries([...list, { id: "e1", trackerId: "t1", date: "2026-12-02", value: true, createdAt: new Date().toISOString() }]);
  });
  out[lang + "-kept"] = await p.evaluate(() => ({ unreadable: localStorage.getItem("memap_entries_unreadable"), entries: localStorage.getItem("memap_entries").slice(0, 60) }));
  out[lang + "-errs"] = errs.slice(0, 3);
  await ctx.close();
}
console.log(JSON.stringify(out, null, 1));
await b.close();
