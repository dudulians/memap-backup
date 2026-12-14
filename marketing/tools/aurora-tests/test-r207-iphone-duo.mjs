// r207 (Dec 14 2026, her question «а с айфоном Duo кто-нибудь скачивал?» → «Да, проверь»): the iPhone Duo folds.
// Folded (466×678pt) its status bar, Dynamic Island and camera stand in a column down the right edge (84pt in the
// developer guides); open it is 951×669pt with the same column, or 669×951pt turned upright. MeMap is built on the
// iOS 27 SDK, so it is drawn under that column, and before r207 the header buttons, the tab bar, the globe's
// buttons and the sheets ran under it. Now the app keeps to the side of it (lib/sideSafe + index.css) while
// backgrounds and dims still reach the edge, and on the wide open screen a bottom sheet is a centred card.
//  C. On the folded and the open screen: no button or text crosses into the column (Welcome, What MeMap will show,
//     Today, World, the You sheet, Settings, a day's questions).
//  B. Backgrounds reach the edge there: the onboarding sky, Today's sea, the sheets' dim.
//  W. On the open screen a bottom sheet is at most 640pt and in the middle of the app; on the folded one it is full.
//  F. Folding and unfolding while the app is open: the column comes and goes, the app follows (no restart).
//  N. A regular iPhone (16 Pro, SE): nothing changes — no side-safe mark, the body is not moved or transformed.
// The browser has no Duo, so Chrome is told the Duo's safe areas (Emulation.setSafeAreaInsetsOverride).
// Run from marketing/tools:  MEMAP_URL=http://localhost:8087/ node aurora-tests/test-r207-iphone-duo.mjs
import { chromium } from "playwright-core";
import { mkdirSync } from "fs";
const URL = process.env.MEMAP_URL ?? "http://localhost:8087/";
const D = "./aurora-tests/work/r207"; mkdirSync(D, { recursive: true });
const b = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });
const fails = [], out = {}, errs = [];
const check = (name, ok, info) => { out[name] = ok ? "ok" : `FAIL ${typeof info === "string" ? info : JSON.stringify(info)}`.slice(0, 500); if (!ok) fails.push(name); };
const FOLDED = { name: "folded", w: 466, h: 678, s: { top: 0, bottom: 34, left: 0, right: 84 } };
const OPEN = { name: "open", w: 951, h: 669, s: { top: 0, bottom: 34, left: 0, right: 84 } };
const UPRIGHT = { name: "open upright", w: 669, h: 951, s: { top: 82, bottom: 34, left: 0, right: 0 } };
const IDS = ["migraine", "said-yes-when-meant-no", "felt-not-like-others", "burned-out-after-work", "argued-with-partner", "slept-enough", "outside-30min", "felt-calm", "headache", "compared-on-social", "kept-going-over-it", "switched-off-from-work", "felt-understood", "let-it-pass", "drank-alcohol"];

const open = async (c) => {
  const ctx = await b.newContext({ viewport: { width: c.w, height: c.h }, deviceScaleFactor: 1.5, locale: "en-US", timezoneId: "America/New_York", hasTouch: true, isMobile: true });
  const p = await ctx.newPage(); p.on("pageerror", (e) => errs.push(`${c.name}: ${e.message}`));
  const cdp = await ctx.newCDPSession(p);
  const insets = (s) => cdp.send("Emulation.setSafeAreaInsetsOverride", { insets: s });
  await insets(c.s);
  return { ctx, p, insets };
};
// buttons and words that reach into the side column
const crossing = (p, s) => p.evaluate((s) => {
  const W = innerWidth, bad = [];
  for (const el of document.querySelectorAll("button, a, input, textarea, [role=button], h1, h2, h3, p, span, label")) {
    if (el.closest("[aria-hidden=true]")) continue;
    const cs = getComputedStyle(el); if (cs.visibility === "hidden" || cs.display === "none" || +cs.opacity === 0) continue;
    const isText = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    if (!/^(BUTTON|A|INPUT|TEXTAREA)$/.test(el.tagName) && el.getAttribute("role") !== "button" && !isText) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2 || r.bottom < 0 || r.top > innerHeight) continue;
    if (s.right && r.right > W - s.right + 1 && r.left < W) bad.push(`"${(el.innerText || el.getAttribute("aria-label") || "").trim().replace(/\s+/g, " ").slice(0, 26)}" +${Math.round(r.right - (W - s.right))}`);
    if (s.left && r.left < s.left - 1 && r.right > 0) bad.push(`"${(el.innerText || "").trim().slice(0, 26)}" left +${Math.round(s.left - r.left)}`);
  }
  return [...new Set(bad)].slice(0, 8);
}, s);
const reachesEdge = (p, sel) => p.evaluate((sel) => { const el = [...document.querySelectorAll(sel)].pop(); if (!el) return "missing"; const r = el.getBoundingClientRect(); return r.left <= 1 && r.right >= innerWidth - 1 ? true : `${Math.round(r.left)}..${Math.round(r.right)} of ${innerWidth}`; }, sel);
const seed = (p) => p.evaluate(async (IDS) => {
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const day = (n) => iso(new Date(Date.now() + n * 864e5));
  const T = day(0), S = day(-10);
  localStorage.clear();
  const set = { memap_ui: "new", memap_links_view: "list", memap_tour_seen: "true", memap_tour_completed: "1", memap_tips_seen: JSON.stringify(["any-order"]), memap_avatar: "11_otter", memap_language: "en", memap_language_chosen: "1", memap_theme: "aurora-light", memap_discover_seen: JSON.stringify({ tour: "2026-01-01" }), memap_first_link_seen: "before", memap_remind_asked: "1", memap_remind_asked2: T, memap_fill_card_hidden: T, memap_analytics_consent: "false" };
  for (const [k, v] of Object.entries(set)) localStorage.setItem(k, v);
  const dz = await import("/src/lib/doors.ts"), st = await import("/src/lib/storage.ts");
  const ids = await dz.ensureTemplates(IDS);
  const at = new Date(`${S}T09:00:00`).toISOString();
  await st.saveTrackers((await st.getTrackers()).map((t) => ({ ...t, createdAt: at })));
  localStorage.setItem("memap_onboarded_at", at); localStorage.setItem("memap_path_start", S);
  localStorage.setItem("memap_door", JSON.stringify({ id: "migraine", trackerId: ids[0], contextTrackerIds: [], startedAt: S }));
  const E = [];
  for (let n = -10; n < 0; n++) { const d = day(n); if (n === -2) continue; ids.forEach((id, i) => E.push({ id: `${n}-${i}`, trackerId: id, date: d, value: (i + n) % 3 === 0, createdAt: new Date(`${d}T21:00:00`).toISOString() })); }
  await st.saveEntries(E);
  return day(-2);
}, IDS);

for (const c of [FOLDED, OPEN]) {
  const tag = c.name;
  // a new person
  { const { ctx, p } = await open(c);
    try {
      await p.goto(URL); await p.waitForTimeout(2600);
      check(`mark ${tag}: side-safe is on`, await p.evaluate(() => document.documentElement.classList.contains("side-safe")));
      let x = await crossing(p, c.s); check(`C ${tag}: Welcome`, !x.length, x);
      check(`B ${tag}: the onboarding sky reaches the edge`, (await reachesEdge(p, ".onb")) === true, await reachesEdge(p, ".onb"));
      await p.screenshot({ path: `${D}/${tag}-welcome.png` });
      await p.locator(".onb button").filter({ hasText: /^Get started/ }).last().click({ noWaitAfter: true }); await p.waitForTimeout(1100);
      x = await crossing(p, c.s); check(`C ${tag}: What MeMap will show`, !x.length, x);
    } catch (e) { errs.push(`${tag} new: ${e.message.split("\n")[0]}`); fails.push(`${tag} new: walk`); }
    await ctx.close(); }
  // ten days in
  { const { ctx, p } = await open(c);
    try {
      await p.goto(URL); await p.waitForTimeout(900);
      const missed = await seed(p);
      await p.reload(); await p.waitForTimeout(2800);
      let x = await crossing(p, c.s); check(`C ${tag}: Today`, !x.length, x);
      check(`B ${tag}: Today's sea reaches the edge`, (await reachesEdge(p, ".memap-sea-bg")) === true, await reachesEdge(p, ".memap-sea-bg"));
      await p.screenshot({ path: `${D}/${tag}-today.png` });
      await p.locator("nav button").filter({ hasText: /^World$/ }).first().click(); await p.waitForTimeout(2200);
      x = await crossing(p, c.s); check(`C ${tag}: World (the globe's buttons)`, !x.length, x);
      await p.screenshot({ path: `${D}/${tag}-world.png` });
      await p.locator("nav button").filter({ hasText: /^Today$/ }).first().click(); await p.waitForTimeout(1200);
      await p.getByRole("button", { name: /^You$/ }).first().click(); await p.waitForTimeout(1300);
      x = await crossing(p, c.s); check(`C ${tag}: the You sheet`, !x.length, x);
      check(`B ${tag}: the sheet's dim reaches the edge`, (await reachesEdge(p, "[data-vaul-overlay]")) === true, await reachesEdge(p, "[data-vaul-overlay]"));
      const sh = await p.evaluate(() => { const r = [...document.querySelectorAll("[data-vaul-drawer]")].pop()?.getBoundingClientRect(); const bw = document.body.clientWidth; return r ? { w: Math.round(r.width), off: Math.round((r.left + r.right) / 2 - bw / 2), bw } : null; });
      if (c === OPEN) check(`W ${tag}: the sheet is a card in the middle (≤ 640)`, sh && sh.w <= 640 && Math.abs(sh.off) <= 2, sh);
      else check(`W ${tag}: the sheet is as wide as the app`, sh && sh.w === sh.bw, sh);
      await p.screenshot({ path: `${D}/${tag}-you.png` });
      await p.getByRole("button", { name: /^Settings/ }).first().click(); await p.waitForTimeout(1300);
      x = await crossing(p, c.s); check(`C ${tag}: Settings`, !x.length, x);
      await p.reload(); await p.waitForTimeout(2800);
      // "Missed a day? … Sat 12": straight into that day's questions
      await p.locator("[data-top-card] button").filter({ hasText: /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun) \d+$/ }).first().click(); await p.waitForTimeout(1500);
      check(`C ${tag}: the questions are open`, await p.getByRole("button", { name: /^Yes$/ }).first().isVisible(), missed);
      x = await crossing(p, c.s); check(`C ${tag}: a day's questions`, !x.length, x);
      await p.screenshot({ path: `${D}/${tag}-questions.png` });
    } catch (e) { errs.push(`${tag} days: ${e.message.split("\n")[0]}`); fails.push(`${tag} days: walk`); }
    await ctx.close(); }
}

// F: fold and unfold with the app open
{ const { ctx, p, insets } = await open(FOLDED);
  try {
    await p.goto(URL); await p.waitForTimeout(900); await seed(p); await p.reload(); await p.waitForTimeout(2600);
    const state = () => p.evaluate(() => ({ on: document.documentElement.classList.contains("side-safe"), w: document.body.clientWidth, vw: innerWidth }));
    let st = await state(); check("F folded: the app is 382 wide, beside the column", st.on && st.w === 382, st);
    await p.setViewportSize({ width: UPRIGHT.w, height: UPRIGHT.h }); await insets(UPRIGHT.s); await p.evaluate(() => window.dispatchEvent(new Event("resize"))); await p.waitForTimeout(700);
    st = await state(); check("F unfolded upright: no column, the app fills the screen", !st.on && st.w === 669, st);
    await p.setViewportSize({ width: OPEN.w, height: OPEN.h }); await insets(OPEN.s); await p.evaluate(() => window.dispatchEvent(new Event("resize"))); await p.waitForTimeout(700);
    st = await state(); check("F open: the app is beside the column again", st.on && st.w === OPEN.w - 84, st);
    await p.setViewportSize({ width: FOLDED.w, height: FOLDED.h }); await insets(FOLDED.s); await p.evaluate(() => window.dispatchEvent(new Event("resize"))); await p.waitForTimeout(700);
    st = await state(); check("F folded again", st.on && st.w === 382, st);
    const x = await crossing(p, FOLDED.s); check("F folded again: nothing in the column", !x.length, x);
  } catch (e) { errs.push(`fold: ${e.message.split("\n")[0]}`); fails.push("F: walk"); }
  await ctx.close(); }

// N: regular iPhones
for (const [name, w, h, s] of [["16 Pro", 402, 874, { top: 62, bottom: 34, left: 0, right: 0 }], ["SE", 375, 667, { top: 20, bottom: 0, left: 0, right: 0 }]]) {
  const { ctx, p } = await open({ name, w, h, s });
  try {
    await p.goto(URL); await p.waitForTimeout(900); await seed(p); await p.reload(); await p.waitForTimeout(2600);
    const st = await p.evaluate(() => { const cs = getComputedStyle(document.body); return { on: document.documentElement.classList.contains("side-safe"), pos: cs.position, tf: cs.transform, w: document.body.clientWidth, vw: innerWidth }; });
    check(`N ${name}: nothing changes`, !st.on && st.pos !== "fixed" && st.tf === "none" && st.w === st.vw, st);
  } catch (e) { errs.push(`${name}: ${e.message.split("\n")[0]}`); fails.push(`N ${name}: walk`); }
  await ctx.close();
}

console.log(JSON.stringify(out, null, 1));
console.log("fails", fails);
console.log("errs", errs);
await b.close();
process.exit(fails.length || errs.length ? 1 : 0);
