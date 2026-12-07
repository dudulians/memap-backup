// One small set of text sizes (her note, Dec 7 2026, on ad storyboards: different font sizes annoy her, "and in the
// app too"). Walks the main screens of the new look (Today, a question card, World and its four cards, an island,
// Notes, You, Settings, the first-day onboarding), takes a picture of each, and lists:
//   - every text size on the screen (px, with a sample),
//   - sizes that are not on the scale (src/lib/typeScale.ts: 28 · 22 · 17 · 14, numbers on charts excepted),
//   - siblings of one list or row whose first line differs in size,
//   - text that is cut off without an ellipsis.
// Usage, from marketing/tools:  node aurora-tests/test-r196-type-scale.mjs <tag> [lang] [port]
import { chromium } from "playwright-core";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "fs";
const [tag = "now", lang = "en", port = "8088"] = process.argv.slice(2);
const RU = lang === "ru";
const BASE = `http://localhost:${port}/`;
const D = `./aurora-tests/work/r196-${tag}-${lang}`; mkdirSync(D, { recursive: true });
const SCALE = [28, 22, 17, 14];
const b = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, locale: RU ? "ru-RU" : "en-US" });
const p = await ctx.newPage();
// the same demo person and the same evening on every run, so pictures before and after a change match
await p.addInitScript(() => { let x = 20261207; Math.random = () => ((x = (x * 16807) % 2147483647) / 2147483647); });
await p.clock.install({ time: new Date(2026, 11, 7, 19, 10, 0) });
const errs = [];
p.on("pageerror", (e) => errs.push(e.message));
p.on("console", (m) => m.type() === "error" && !/InAppReview|favicon|Failed to load resource|Sentry/.test(m.text()) && errs.push(m.text()));

// the demo person is made once and kept in work/, so two versions of the app show the very same answers
const FIXTURE = `./aurora-tests/work/r196-person-${lang}.json`;
const seed = async (who) => {
  await p.goto(BASE); await p.waitForTimeout(900);
  if (who === "demo" && existsSync(FIXTURE)) {
    await p.evaluate((all) => { localStorage.clear(); for (const [k, v] of Object.entries(all)) localStorage.setItem(k, v); }, JSON.parse(readFileSync(FIXTURE, "utf8")));
    await p.reload(); await p.waitForTimeout(2600);
    return;
  }
  await p.evaluate(async ({ who, RU }) => {
    const iso = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
    localStorage.clear();
    localStorage.setItem("memap_language", RU ? "ru" : "en"); localStorage.setItem("memap_language_chosen", "true");
    localStorage.setItem("memap_theme", "aurora-light");
    if (who === "demo") {
      const g = await import("/src/lib/demoDataGenerator.ts"); let T = [], E = [];
      for (const id of ["showcase", "relationship-reality", "body"]) { const r = g.generateDemoData(id); T = T.concat(r.newTrackers); E = E.concat(r.newEntries); }
      const seen = new Set(); T = T.filter((t) => { if (seen.has(t.title)) return false; seen.add(t.title); return true; });
      // without the said-yes question: she does not want it shown as an example (Dec 2026)
      T = T.filter((t) => !/Agreed to something|«да» когда|Соглас/i.test(`${t.title} ${t.questionText || ""}`));
      // one question in her own, longer words: the old card set it smaller than the short ones next to it
      const happy = T.find((t) => /happy|счастлив/i.test(t.title));
      if (happy) T.push({ ...happy, id: "own-lunch", title: RU ? "Нормальный обед" : "Proper lunch break", sortIndex: (happy.sortIndex ?? 0) + 0.5,
        questionText: RU ? "Был ли у меня нормальный обед не за рабочим столом?" : "Did I take a proper lunch break away from my desk today?" });
      const ids = new Set(T.map((t) => t.id)); E = E.filter((e) => ids.has(e.trackerId) && e.date !== iso(0));
      localStorage.setItem("memap_trackers", JSON.stringify(T)); localStorage.setItem("memap_entries", JSON.stringify(E));
      localStorage.setItem("memap_path_start", [...E.map((e) => e.date)].sort()[0]);
      localStorage.setItem("memap_ui", "new"); localStorage.setItem("memap_links_view", "list"); localStorage.setItem("memap_tour_seen", "true");
      localStorage.setItem("memap_avatar", "11_otter"); localStorage.setItem("memap_map_view", "globe");
      for (const k of ["memap_tour_today", "memap_tour_world", "memap_tour_completed"]) localStorage.setItem(k, "1");
    }
  }, { who, RU });
  if (who === "demo") writeFileSync(FIXTURE, await p.evaluate(() => JSON.stringify({ ...localStorage })));
  await p.reload(); await p.waitForTimeout(2600);
};

// what is on the open sheet (or the page), all of it, also the part below the fold: every text size, sizes off the scale, siblings that differ, text cut off
const scan = () => p.evaluate((SCALE) => {
  const vis = (el) => {
    const r = el.getBoundingClientRect(), s = getComputedStyle(el);
    return r.width > 1 && r.height > 1 && s.visibility !== "hidden" && s.display !== "none" && Number(s.opacity) > 0.05;
  };
  const dialogs = [...document.querySelectorAll("[role=dialog], [data-vaul-drawer]")].filter(vis);
  const root = dialogs.length ? dialogs[dialogs.length - 1] : document.body;
  const ownText = (el) => [...el.childNodes].filter((n) => n.nodeType === 3 && n.textContent.trim()).map((n) => n.textContent.trim()).join(" ");
  const isNumber = (s) => /^[\d\s.,:%+\-–/×·]+$/.test(s) || /^\p{Extended_Pictographic}/u.test(s);
  const sizes = {}, off = [], cut = [], dots = [];
  const texts = [];
  for (const el of root.querySelectorAll("*")) {
    if (!vis(el)) continue;
    const t = ownText(el); if (!t) continue;
    const s = getComputedStyle(el), px = Math.round(parseFloat(s.fontSize) * 10) / 10;
    const inSvg = !!el.closest("svg");
    const entry = { el, px, t: t.slice(0, 38), w: s.fontWeight, up: s.textTransform === "uppercase", num: isNumber(t), svg: inSvg };
    texts.push(entry);
    (sizes[px] ||= []).length < 3 && sizes[px].push(t.slice(0, 26));
    if (!SCALE.includes(px) && !entry.num && !inSvg) off.push(`${px}px "${t.slice(0, 34)}"`);
    if (!inSvg && el.scrollWidth > el.clientWidth + 2 && /hidden|clip/.test(s.overflowX) && s.textOverflow !== "ellipsis" && !s.webkitLineClamp?.match(/\d/)) cut.push(`${px}px "${t.slice(0, 34)}"`);
    if (!inSvg && el.scrollWidth > el.clientWidth + 2 && s.textOverflow === "ellipsis") dots.push(`${px}px "${t.slice(0, 34)}"`);
  }
  // siblings: children of one parent, same tag, each with text; compare the size of each child's first line
  const lead = (el) => { for (const x of texts) if (x.el === el || el.contains(x.el)) { if (!x.up) return x; } return null; };
  const odd = [];
  for (const P of root.querySelectorAll("*")) {
    const kids = [...P.children].filter((c) => vis(c) && c.textContent.trim());
    if (kids.length < 2) continue;
    const byTag = {};
    for (const c of kids) (byTag[c.tagName + ":" + (c.getAttribute("role") || "")] ||= []).push(c);
    for (const group of Object.values(byTag)) {
      if (group.length < 2) continue;
      const leads = group.map(lead).filter(Boolean);
      const set = [...new Set(leads.map((x) => x.px))];
      if (set.length > 1) odd.push(leads.map((x) => `${x.px}px "${x.t.slice(0, 22)}"`).join(" | "));
    }
  }
  return { sizes, off: [...new Set(off)], odd: [...new Set(odd)].slice(0, 40), cut: [...new Set(cut)], dots: [...new Set(dots)] };
}, SCALE);

const report = {};
let n = 0;
const shot = async (name) => {
  await p.waitForTimeout(700);
  const file = `${String(++n).padStart(2, "0")}-${name}.png`;
  await p.screenshot({ path: `${D}/${file}` });
  report[name] = { shot: file, ...(await scan()) };
};
const vis = (loc) => loc.isVisible().catch(() => false);
const close = async () => {
  for (let k = 0; k < 4; k++) {
    const c = p.locator(`[role=dialog] button[aria-label="${RU ? "Закрыть" : "Close"}"], [role=dialog] button:text-is("${RU ? "Закрыть" : "Close"}")`).last();
    if (await vis(c)) { await c.click().catch(() => {}); await p.waitForTimeout(600); continue; }
    if (await p.locator("[role=dialog]").count()) { await p.keyboard.press("Escape"); await p.waitForTimeout(500); } else break;
  }
};
let scrolled = 0;
const step = async (name, fn) => { try { await fn(); } catch (e) { errs.push(`STEP ${name}: ${e.message.split("\n")[0].slice(0, 160)}`); await close(); } };
const tap = async (loc, wait = 1400) => { await loc.click({ force: true }); await p.waitForTimeout(wait); resetScroll(); };
const scrollSheet = async (y) => { await p.mouse.move(195, 620); await p.mouse.wheel(0, y - scrolled); scrolled = y; await p.waitForTimeout(600); };
const resetScroll = () => { scrolled = 0; };

try {
  // ── a person with 60 days of answers
  await seed("demo");
  await close();
  await shot("today");
  await p.mouse.wheel(0, -1600); await p.waitForTimeout(500);
  await shot("today-up");
  // the step under Start (the week report), then the next Start (the question card)
  for (const nm of ["start-1", "start-2"]) {
    const start = p.locator(".path-start-body").first();
    if (!(await vis(start))) { report[nm] = { missing: "Start not visible" }; break; }
    await start.click({ force: true }); await p.waitForTimeout(1600); resetScroll();
    await shot(nm);
    await scrollSheet(700); await shot(`${nm}-b`);
    const yes = p.getByRole("button", { name: RU ? /^да$/i : /^yes$/i }).last();
    // every question of the step, so a short and a long question can be compared
    for (let q = 2; q <= 6 && (await vis(yes)); q++) { await yes.click(); await p.waitForTimeout(800); await shot(`${nm}-q${q}`); }
    await close(); await p.waitForTimeout(900);
    await shot(`${nm}-after`);
  }
  await p.goto(BASE); await p.waitForTimeout(2400); await close();
  // World and its four cards
  await p.locator("nav button").nth(1).click(); await p.waitForTimeout(2400);
  await close();
  await shot("world");
  for (const [re, nm] of RU ? [[/Мои дни/, "my-days"], [/Связи/, "links"], [/Когда действовать/, "when-to-act"], [/Что помогает/, "what-helps"]]
                            : [[/My days/, "my-days"], [/Links/, "links"], [/When to act/, "when-to-act"], [/What helps/, "what-helps"]]) {
    const card = p.getByRole("button", { name: re }).first();
    if (!(await vis(card))) { report[nm] = { missing: String(re) }; continue; }
    await card.click().catch(() => {}); await p.waitForTimeout(1500); resetScroll();
    await shot(nm);
    await scrollSheet(650); await shot(`${nm}-2`);
    await scrollSheet(1400); await shot(`${nm}-3`);
    await close();
  }
  // an island (its page)
  const isl = p.locator(".planet-label").first();
  if (await vis(isl)) {
    await isl.click({ force: true }).catch(() => {}); await p.waitForTimeout(1600); resetScroll(); await shot("island");
    await scrollSheet(700); await shot("island-2");
    await close();
  } else report.island = { missing: "no island label" };
  // Notes
  await p.locator("nav button").nth(2).click(); await p.waitForTimeout(1600); await close();
  await shot("notes");
  // You and Settings
  await p.locator("nav button").nth(0).click(); await p.waitForTimeout(1500); await close();
  await p.locator("[data-coachmark=settings-button]").first().click().catch(() => {}); await p.waitForTimeout(1500); resetScroll();
  await shot("you");
  await scrollSheet(800); await shot("you-2");
  const set = p.getByRole("button", { name: RU ? /Настройки/ : /Settings/ }).last();
  if (await vis(set)) { await set.click().catch(() => {}); await p.waitForTimeout(1400); resetScroll(); await shot("settings"); await scrollSheet(700); await shot("settings-2"); await scrollSheet(1500); await shot("settings-3"); }
  else { await scrollSheet(2000); if (await vis(set)) { await set.click(); await p.waitForTimeout(1400); await shot("settings"); await scrollSheet(700); await shot("settings-2"); } else report.settings = { missing: "no Settings button" }; }
  await close();

  // the rest of the sheets, one step each
  const W = RU ? { world: 1, myDays: /Мои дни/, chart: /^График$/, links: /Связи/, act: /Когда действовать/, tryIt: /Попробовать/, helps: /Что помогает/, write: /Написать/, you: 0, myQ: /Мои вопросы/, how: /Как устроен/, add: /Добавить вопрос|Новый вопрос/, sound: /Звук/, help: /Помощь/, data: /Данные/, newIsland: /Новый остров/ }
                : { world: 1, myDays: /My days/, chart: /^Chart$/, links: /Links/, act: /When to act/, tryIt: /Try it for/, helps: /What helps/, write: /Write a note/, you: 0, myQ: /My questions/, how: /How MeMap works/, add: /Add a question|New question/, sound: /Sound/, help: /^Help$/, data: /Data & Privacy/, newIsland: /New island/ };
  const toWorld = async () => { await close(); await p.locator("nav button").nth(1).click(); await p.waitForTimeout(1800); await close(); };
  const openYou = async () => { await close(); await p.locator("nav button").nth(0).click(); await p.waitForTimeout(1200); await close(); await tap(p.locator("[data-coachmark=settings-button]").first()); };
  await step("chart", async () => { await toWorld(); await tap(p.getByRole("button", { name: W.myDays }).first()); await tap(p.getByRole("tab", { name: W.chart }).first(), 1800); await shot("chart"); });
  await step("day", async () => { await toWorld(); await tap(p.getByRole("button", { name: W.myDays }).first()); await tap(p.locator("[role=dialog] button").filter({ hasText: /^3$/ }).first()); await shot("day"); });
  await step("link-open", async () => { await toWorld(); await tap(p.getByRole("button", { name: W.links }).first()); await tap(p.locator("[data-link-sentence]").nth(1)); await shot("link-open"); });
  await step("try-pick", async () => { await toWorld(); await tap(p.getByRole("button", { name: W.act }).first()); await tap(p.getByRole("button", { name: W.tryIt }).first(), 1600); await shot("try-pick"); });
  await step("helps-try", async () => { await toWorld(); await tap(p.getByRole("button", { name: W.helps }).first()); await tap(p.locator("[role=dialog] button.raised-btn").last(), 1600); await shot("helps-try"); });
  await step("new-island", async () => { await toWorld(); await tap(p.getByRole("button", { name: W.newIsland }).first()); await shot("new-island"); });
  await step("note", async () => { await close(); await p.locator("nav button").nth(2).click(); await p.waitForTimeout(1200); await close(); await tap(p.getByRole("button", { name: W.write }).first()); await shot("note"); });
  await step("my-questions", async () => { await openYou(); await tap(p.getByRole("button", { name: W.myQ }).first(), 1800); await shot("my-questions"); });
  await step("how", async () => { await openYou(); await tap(p.getByRole("button", { name: W.how }).first()); await shot("how"); });
  for (const [nm, re] of [["sound", W.sound], ["help", W.help], ["data", W.data]]) {
    await step(nm, async () => { await openYou(); await tap(p.getByRole("button", { name: RU ? /Настройки/ : /Settings/ }).last()); await tap(p.getByRole("button", { name: re }).first()); await shot(`settings-${nm}`); });
  }
  await close();

  // ── a brand-new person: the onboarding, first screens
  await seed("new");
  for (let k = 1; k <= 7; k++) {
    await shot(`onboarding-${k}`);
    // pick the first option if a list of options is shown, then the main button
    const opt = p.locator("[aria-pressed=false], [role=option]").first();
    if (await vis(opt)) { await opt.click().catch(() => {}); await p.waitForTimeout(300); }
    const go = p.locator("button.raised-btn, button[data-variant=default]").filter({ hasNotText: /^$/ }).last();
    if (!(await vis(go))) break;
    await go.click().catch(() => {}); await p.waitForTimeout(1300);
  }
} catch (e) { errs.push("SCRIPT: " + e.message.slice(0, 300)); await shot("crash").catch(() => {}); }

writeFileSync(`${D}/report.json`, JSON.stringify({ report, errs }, null, 1));
// a short summary: per screen, the sizes in use, how many sizes are off the scale, how many sibling groups differ
const sum = Object.entries(report).map(([k, v]) => v.missing ? `${k}: MISSING ${v.missing}` :
  `${k}: sizes ${Object.keys(v.sizes).map(Number).sort((a, c) => a - c).join(" ")} | off-scale ${v.off.length} | siblings differ ${v.odd.length} | cut ${v.cut.length}`);
console.log(sum.join("\n"));
console.log("errors:", errs.length, errs.slice(0, 5).join(" || "));
await b.close();
