// r216 (her note on the 2.0.3 TestFlight build, Dec 16 2026): new people can fill in days BEFORE their start, because
// some kept a history on paper. Before, the week strip showed the days before the start faint and they could not be
// tapped; nothing went further back.
//
// Checks, in headless Chrome against the wt-icloud dev server (Run from marketing/tools: node aurora-tests/test-r216-earlier-days.mjs):
//  1. a new person who began today: the strip's days before the start are not faint, can be tapped, have no pencil,
//     and VoiceOver says "before your start"; a tap opens that day's questions with ‹ › and "Next day"
//  2. filling a day of the start's own week takes it into week 1 (the start moves back, never past Monday)
//  3. "Add earlier days" over the path opens the Earlier days page: weekdays Mon–Sun, the start's flag, months back
//     a year before the start and no further; a day there opens its questions, "Next day" goes on, Done at the start
//  4. how they count: still Week 1, no earlier weeks or reports, the flame counts only from the start, the links'
//     day count includes them, the button names them; an earlier week's day never moves the start
//  5. iCloud: the earlier days and their mark reach a second phone through the merge
//  6. an old user's days before the new look still light the flame, also after one of them is corrected in My days
//  7. RU words
// Shots in work/earlier-days/ (was/became pictures come from make-r216-boards.mjs).
import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";
const D = "aurora-tests/work/earlier-days"; mkdirSync(D, { recursive: true });
const URL = `http://localhost:${process.env.PORT || "8087"}/`;
let fails = 0, passes = 0;
const ok = (what, cond, info) => { console.log(`${cond ? "PASS" : "FAIL"} ${what}${cond || info === undefined ? "" : "  " + JSON.stringify(info).slice(0, 600)}`); if (cond) passes++; else fails++; };
const wait = (p, ms) => p.waitForTimeout(ms);
const b = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });
const errs = [];

const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const add = (s, n) => { const d = new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10) + n); return iso(d); };
const TODAY = iso(new Date());
const MON = add(TODAY, -((new Date().getDay() + 6) % 7));
const midWeek = TODAY !== MON;

// a new person: onboarded today (start = today), five questions, today's evening not answered yet
const open = async ({ lang = "en", old = false } = {}) => {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const p = await ctx.newPage(); p.on("pageerror", (e) => errs.push(e.message));
  await (await ctx.newCDPSession(p)).send("Emulation.setSafeAreaInsetsOverride", { insets: { top: 62, bottom: 34, left: 0, right: 0 } });
  await p.goto(URL); await wait(p, 900);
  await p.evaluate(async ({ lang, old, TODAY }) => {
    localStorage.clear();
    const set = { memap_ab_onb: "A", memap_ui: "new", memap_links_view: "list", memap_theme: "aurora-light", memap_language: lang, memap_language_chosen: "1",
      memap_tour_seen: "true", memap_tour_completed: "1", memap_tour_world: "1", memap_first_link_seen: "before", memap_remind_asked: "1", memap_playful: "on",
      memap_examples_seen: JSON.stringify(["link", "month", "rule", "test", "chart", "chart-one"]), memap_tips_seen: JSON.stringify(["any-order", "old-look", "report"]),
      memap_first_day_pick: "tonight" };
    for (const [k, v] of Object.entries(set)) localStorage.setItem(k, v);
    const g = await import("/src/lib/demoDataGenerator.ts"), st = await import("/src/lib/storage.ts"), dz = await import("/src/lib/doors.ts");
    localStorage.setItem("memap_discover_seen", JSON.stringify({ tour: dz.daysAgoIso(1) }));
    const r = g.generateDemoData("work-home");
    const trackers = r.newTrackers.slice(0, 5);
    await st.saveTrackers(trackers);
    if (old) {
      // an old user: the new look began 10 days ago, answers every evening for 30 days (the old look before it)
      const es = [];
      for (let k = 0; k < 30; k++) for (const tr of trackers) es.push({ id: crypto.randomUUID(), trackerId: tr.id, date: dz.daysAgoIso(k), value: (k + tr.title.length) % 3 === 0 });
      await st.saveEntries(es);
      localStorage.setItem("memap_path_start", dz.daysAgoIso(10));
      localStorage.setItem("memap_upgrade_invite", "accepted");
    } else {
      await st.saveEntries([]);
      localStorage.setItem("memap_path_start", TODAY);
    }
  }, { lang, old, TODAY });
  await p.reload(); await p.waitForSelector("[data-earlier-open]", { timeout: 15000 }); await wait(p, 1500);
  return { ctx, p };
};
const ls = (p, k) => p.evaluate((k) => localStorage.getItem(k), k);
const model = (p) => p.evaluate(async () => {
  const st = await import("/src/lib/storage.ts"), ps = await import("/src/lib/pathSteps.ts");
  const [t, e] = await Promise.all([st.getTrackers(), st.getEntries()]);
  const m = ps.pathModel(t, e);
  return { week: m.week, pastWeeks: m.pastWeeks.length, streak: m.streak, start: m.start, counted: ps.countedDays(t, e).length, entries: e.length, chests: Object.keys(ps.getChests()).length, prior: m.prior };
});
// every question of the open day sheet: Yes for the first two, No for the rest
const answerSheet = async (p) => {
  const groups = await (await p.evaluateHandle(() => [...document.querySelectorAll("[role=dialog]")].pop())).asElement().$$(".seg[role=group]");
  for (let i = 0; i < groups.length; i++) { const bt = await groups[i].$$("button"); await bt[i < 2 ? 0 : 1].click(); await wait(p, 120); }
  await wait(p, 400);
  return groups.length;
};
const sheet = (p) => p.evaluate(() => {
  // the day sheet lies over the page (both are dialogs): the last one
  const d = [...document.querySelectorAll("[role=dialog]")].pop();
  if (!d || !d.querySelector("[data-day-line]")) return null;
  return { title: d.querySelector("h2")?.textContent.trim(), walk: !!d.querySelector("[data-day-walk]"), line: d.querySelector("[data-day-line]")?.textContent.trim(),
    next: d.querySelector("[data-day-next]")?.textContent.trim() ?? null, back: !!d.querySelector("[data-day-back]") && !d.querySelector("[data-day-back]").disabled,
    pressed: d.querySelectorAll("[aria-pressed=true]").length };
});
const closeSheet = async (p) => { await p.keyboard.press("Escape"); await wait(p, 700); };

// ---------------------------------------------------------------- 1–4: a new person, EN
{
  const { ctx, p } = await open();
  await p.screenshot({ path: `${D}/1-today.png` });
  const strip = await p.evaluate(() => [...document.querySelectorAll("header [data-strip-cell]")].map((el) => ({
    d: el.getAttribute("data-strip-cell"), disabled: el.disabled, before: el.hasAttribute("data-strip-before"), label: el.getAttribute("aria-label"),
    opacity: +getComputedStyle(el).opacity, pencil: !!el.querySelector("[data-strip-pencil]") })));
  const pre = strip.filter((c) => c.d < TODAY);
  if (midWeek) {
    ok(`strip: ${pre.length} days before the start, none faint or locked, no pencil`, pre.length > 0 && pre.every((c) => c.before && !c.disabled && c.opacity === 1 && !c.pencil), pre);
    ok("strip: VoiceOver says «before your start»", pre.every((c) => /before your start/.test(c.label)), pre.map((c) => c.label));
    // a day of the start's week: its questions, all at once, walking from day to day
    const day = pre[pre.length - 1].d;
    await p.click(`header [data-strip-cell="${day}"]`); await wait(p, 900);
    let s = await sheet(p);
    ok(`strip tap on ${day}: the day's questions open with ‹ › and "Answer what you remember"`, s && s.walk && /Answer what you remember/.test(s.line) && s.back, s);
    ok("the last day before the start says Done, not Next day", s && s.next === "Done", s);
    await p.screenshot({ path: `${D}/2-strip-day.png` });
    const n = await answerSheet(p);
    await closeSheet(p);
    const m = await model(p);
    ok(`filled ${day} (${n} questions): the start's own week takes it in, start ${m.start}`, m.start === day && m.week === 0, m);
    ok("…and it is not an earlier day (it counts on the path)", !(JSON.parse((await ls(p, "memap_earlier_days")) || "[]")).includes(day));
    const lit = await p.evaluate((d) => { const el = document.querySelector(`header [data-strip-cell="${d}"] [data-strip-date]`); return el ? getComputedStyle(el).backgroundImage : ""; }, day);
    ok("the strip shows it gold", /gradient/.test(lit), lit);
    await p.screenshot({ path: `${D}/3-strip-filled.png` });
  } else {
    console.log("SKIP strip checks: today is a Monday, no day of this week is before the start");
  }

  // the button over the path
  await p.evaluate(() => document.querySelector("main")?.scrollTo(0, 0)); await wait(p, 700);
  const btn = await p.evaluate(() => { const el = document.querySelector("[data-earlier-open]"); return el ? { text: el.textContent.trim(), w: el.getBoundingClientRect().width } : null; });
  ok("over the path: «Add earlier days»", btn && btn.text === "Add earlier days" && btn.w > 60, btn);
  await p.screenshot({ path: `${D}/4-path-top.png` });
  await p.click("[data-earlier-open]"); await wait(p, 900);
  const page = await p.evaluate(() => {
    const pg = document.querySelector("[data-earlier-page]");
    return pg ? { title: pg.querySelector("h2")?.textContent.trim(), month: pg.querySelector("[data-earlier-month]")?.textContent.trim(),
      weekdays: [...pg.querySelectorAll(".grid-cols-7")[0].children].map((x) => x.textContent.trim()).join(""), flag: !!pg.querySelector("[data-earlier-start]"),
      back: document.querySelector("[data-full-page] button")?.textContent.trim() } : null;
  });
  const startNow = (await model(p)).start;
  const monthOf = new Date(+startNow.slice(0, 4), +startNow.slice(5, 7) - 1, +startNow.slice(8, 10) - 1).toLocaleDateString("en-US", { month: "long", year: "numeric" });
  ok(`Earlier days page: title, ${monthOf}, weekdays Mon–Sun, the start's flag`, page && page.title === "Earlier days" && page.month === monthOf && page.weekdays === "MTWTFSS" && (page.flag || startNow.slice(0, 7) !== add(startNow, -1).slice(0, 7)), page);
  await p.screenshot({ path: `${D}/5-earlier-page.png` });

  // a year back and no further
  let clicks = 0;
  while (clicks < 20 && await p.evaluate(() => !document.querySelector("[data-earlier-prev]").disabled)) { await p.click("[data-earlier-prev]"); await wait(p, 120); clicks++; }
  const first = await p.evaluate(() => document.querySelector("[data-earlier-month]").textContent.trim());
  const yearBack = new Date(+startNow.slice(0, 4), +startNow.slice(5, 7) - 1, +startNow.slice(8, 10) - 365);
  ok(`months back to a year before the start (${clicks} taps, stops at ${first})`, first === yearBack.toLocaleDateString("en-US", { month: "long", year: "numeric" }) && clicks >= 11 && clicks <= 13, { clicks, first });
  const tooOld = await p.evaluate((d) => { const el = document.querySelector(`[data-earlier-day="${d}"]`); return el ? el.disabled : "absent"; }, add(iso(yearBack), -1));
  ok("a day more than a year before the start can't be tapped", tooOld === true || tooOld === "absent", tooOld);

  // a month with a paper history: back to the month before the start's month, its 3rd day, then "Next day"
  for (let k = 0; k < clicks; k++) { await p.click("[data-earlier-next]"); await wait(p, 100); }
  await p.click("[data-earlier-prev]"); await wait(p, 300);
  const prevMonth = await p.evaluate(() => document.querySelector("[data-earlier-month]").textContent.trim());
  const d3 = (() => { const s = add(startNow.slice(0, 8) + "01", -1); return s.slice(0, 8) + "03"; })();
  await p.click(`[data-earlier-day="${d3}"]`); await wait(p, 900);
  let s = await sheet(p);
  ok(`${prevMonth}: a tap on ${d3} opens its questions over the page`, s && s.walk && s.next === "Next day", s);
  await answerSheet(p);
  await p.click("[data-day-next]"); await wait(p, 700);
  s = await sheet(p);
  const d4 = add(d3, 1);
  ok(`"Next day" goes on to ${d4}, nothing chosen yet`, s && s.title && s.pressed === 0 && new RegExp(String(+d4.slice(8))).test(s.title), s);
  await answerSheet(p);
  await p.screenshot({ path: `${D}/6-earlier-day.png` });
  await closeSheet(p);
  await wait(p, 500);
  const gold = await p.evaluate((ds) => ds.map((d) => /gradient/.test(getComputedStyle(document.querySelector(`[data-earlier-day="${d}"]`)).backgroundImage)), [d3, d4]);
  ok("both days are gold on the page", gold.every(Boolean), gold);
  const count = await p.evaluate(() => [...(document.querySelector("[data-earlier-count]")?.children ?? [])].map((x) => x.textContent.trim()).join(" "));
  ok(`the page counts them: «${count}»`, /^2 days before your start$/.test(count ?? ""), count);
  await p.screenshot({ path: `${D}/7-earlier-page-filled.png` });
  const early = JSON.parse((await ls(p, "memap_earlier_days")) || "[]");
  ok("both are kept as earlier days (for the flame, synced)", early.includes(d3) && early.includes(d4), early);
  ok("the start did not move for an earlier week's day", (await model(p)).start === startNow);

  // a run of paper days right up to the start: the flame must not light from them
  await p.evaluate(async ({ startNow, TODAY }) => {
    const st = await import("/src/lib/storage.ts"), ed = await import("/src/lib/earlierDays.ts");
    const [t, e] = await Promise.all([st.getTrackers(), st.getEntries()]);
    const es = [...e];
    const dayIso = (s, n) => { const d = new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10) + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
    // 20 days before the start, as the sheet saves them (noteEarlierDay first, then the answers)
    for (let k = 1; k <= 20; k++) { const d = dayIso(startNow, -k); if (es.some((x) => x.date === d)) continue; ed.noteEarlierDay(d, false); for (const tr of t) es.push({ id: crypto.randomUUID(), trackerId: tr.id, date: d, value: k % 2 === 0 }); }
    // and the days from the start to today answered in the app
    for (let d = startNow; d <= TODAY; d = dayIso(d, 1)) if (!es.some((x) => x.date === d)) for (const tr of t) es.push({ id: crypto.randomUUID(), trackerId: tr.id, date: d, value: true });
    await st.saveEntries(es);
  }, { startNow, TODAY });
  await p.keyboard.press("Escape"); await wait(p, 600);
  await p.reload(); await p.waitForSelector(".path-week-label", { timeout: 15000 }); await wait(p, 1500);
  const m = await model(p);
  const inApp = Math.round((Date.parse(TODAY) - Date.parse(startNow)) / 864e5) + 1;
  ok(`the flame counts the ${inApp} evenings from the start, not the 20 paper days before it (flame ${m.streak})`, m.streak === inApp, m);
  ok("still Week 1: no earlier weeks, no reports for them", m.week === 0 && m.pastWeeks === 0 && m.chests === 0, m);
  ok(`links count the paper days (${m.counted} days with answers ≥ 22)`, m.counted >= 22, m);
  const flame = await p.evaluate(() => document.querySelector("[aria-label$='in a row']")?.getAttribute("aria-label") ?? null);
  ok(`the header flame says the same (${flame})`, inApp < 2 ? !flame : new RegExp(`\\b${inApp}\\b`).test(flame ?? ""), flame);
  const weekTitle = await p.evaluate(() => document.querySelector(".path-week-label")?.textContent.trim());
  ok(`the path's week is «${weekTitle}»`, /^Week 1\b/.test(weekTitle ?? ""), weekTitle);
  // a new person's first week stays their first: paper days are not an old user's history
  const firstLine = await p.evaluate(() => [...document.querySelectorAll("main *")].map((e) => e.childElementCount === 0 ? e.textContent.trim() : "").find((s) => /week.s report/i.test(s)) ?? null);
  ok(`the report still says first week (${firstLine})`, m.prior === 0 && (firstLine === null || /first week/i.test(firstLine)), { prior: m.prior, firstLine });
  await p.evaluate(() => document.querySelector("main")?.scrollTo(0, 0)); await wait(p, 600);
  const btn2 = await p.evaluate(() => document.querySelector("[data-earlier-open]")?.textContent.trim());
  ok(`the button names them: «${btn2}»`, /^2[12] days before your start$/.test(btn2 ?? ""), btn2);
  await p.screenshot({ path: `${D}/8-path-top-with-days.png` });
  // a per-question streak (the confetti every 7 days) doesn't run through the paper either
  const per = await p.evaluate(async () => { const st = await import("/src/lib/storage.ts"), s = await import("/src/lib/streaks.ts"); const [t, e] = await Promise.all([st.getTrackers(), st.getEntries()]); return s.calculateStreak(t[0].id, e).currentStreak; });
  ok(`a question's own run is ${per} too`, per === inApp, per);

  // the start's week rule, directly: an earlier week's day never moves the start, a day of its week does (young path)
  const rule = await p.evaluate(async ({ MON }) => {
    const ps = await import("/src/lib/pathSteps.ts");
    const keep = localStorage.getItem("memap_path_start");
    const dayIso = (s, n) => { const d = new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10) + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
    const today = new Date(); const t = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
    localStorage.setItem("memap_path_start", t);
    ps.extendPathStart(dayIso(MON, -1)); const sunday = localStorage.getItem("memap_path_start");
    ps.extendPathStart(MON); const monday = localStorage.getItem("memap_path_start");
    localStorage.setItem("memap_path_start", keep);
    return { sunday, monday, t };
  }, { MON });
  ok("last Sunday never moves the start (no «Week 2» on day 1)", rule.sunday === rule.t, rule);
  ok("this week's Monday does", midWeek ? rule.monday === MON : rule.monday === rule.t, rule);

  // 5. iCloud: phone A (this one) and a new phone B with tonight's answers only
  const sync = await p.evaluate(async () => {
    const eng = await import("/src/lib/sync/engine.ts"), keys = await import("/src/lib/sync/keys.ts");
    const mem = (init) => { const m = new Map(Object.entries(init)); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m }; };
    const A = mem(Object.fromEntries(Object.keys(localStorage).map((k) => [k, localStorage.getItem(k)])));
    const la = eng.loadLedger(A); eng.observe(A, la); const ra = eng.merge(A, la, null);
    const es = JSON.parse(A.getItem("memap_entries"));
    const tonight = es.filter((e) => e.date === es.map((x) => x.date).sort().pop());
    const B = mem({ memap_trackers: A.getItem("memap_trackers"), memap_entries: JSON.stringify(tonight), memap_path_start: tonight[0].date });
    const lb = eng.loadLedger(B); eng.observe(B, lb); eng.merge(B, lb, ra.doc);
    const be = JSON.parse(B.getItem("memap_entries"));
    return { def: keys.SYNC_KEYS.find((k) => k.key === "memap_earlier_days")?.kind, entriesDef: keys.SYNC_KEYS.find((k) => k.key === "memap_entries")?.kind,
      a: es.length, b: be.length, earlyA: JSON.parse(A.getItem("memap_earlier_days") || "[]").length, earlyB: JSON.parse(B.getItem("memap_earlier_days") || "[]").length,
      startA: A.getItem("memap_path_start"), startB: B.getItem("memap_path_start"), firstB: be.map((e) => e.date).sort()[0], firstA: es.map((e) => e.date).sort()[0] };
  });
  ok(`iCloud: the earlier days' mark syncs as a set, the answers as entries (${sync.def}, ${sync.entriesDef})`, sync.def === "set" && sync.entriesDef === "list", sync);
  ok(`iCloud: a second phone gets all ${sync.a} answers, back to ${sync.firstA}, and the ${sync.earlyA} marks`, sync.b === sync.a && sync.firstB === sync.firstA && sync.earlyB === sync.earlyA && sync.earlyA >= 20, sync);
  ok("iCloud: the start stays the earliest of the two phones, not the first paper day", sync.startB === sync.startA, sync);
  await ctx.close();
}

// ---------------------------------------------------------------- 6: an old user, their days of the old look
{
  const { ctx, p } = await open({ old: true });
  let m = await model(p);
  ok(`old user: 30 evenings in a row, 19 of them before the new look, flame ${m.streak}`, m.streak === 30, m);
  // a correction in My days of a day before the start (it already had answers): not an earlier day
  await p.evaluate(async () => {
    const dz = await import("/src/lib/doors.ts"), ed = await import("/src/lib/earlierDays.ts");
    ed.noteEarlierDay(dz.daysAgoIso(15), true);
  });
  m = await model(p);
  ok("old user: correcting an old day keeps the flame at 30", m.streak === 30 && !(await ls(p, "memap_earlier_days")), m);
  await p.evaluate(() => document.querySelector("main")?.scrollTo(0, 0)); await wait(p, 700);
  const btn = await p.evaluate(() => document.querySelector("[data-earlier-open]")?.textContent.trim());
  ok(`old user: the button over the path counts the old days: «${btn}»`, /^19 days before your start$/.test(btn ?? ""), btn);
  await ctx.close();
}

// ---------------------------------------------------------------- 7: RU
{
  const { ctx, p } = await open({ lang: "ru" });
  await p.evaluate(() => document.querySelector("main")?.scrollTo(0, 0)); await wait(p, 700);
  const btn = await p.evaluate(() => document.querySelector("[data-earlier-open]")?.textContent.trim());
  ok(`RU: «${btn}»`, btn === "Добавить дни до старта", btn);
  await p.click("[data-earlier-open]"); await wait(p, 900);
  const pg = await p.evaluate(() => ({ title: document.querySelector("[data-earlier-page] h2")?.textContent.trim(), line: document.querySelector("[data-earlier-page] p")?.textContent.trim(),
    wd: [...document.querySelectorAll("[data-earlier-page] .grid-cols-7")[0].children].map((x) => x.textContent.trim()).join(" ") }));
  ok(`RU page: «${pg.title}», weekdays ${pg.wd}`, pg.title === "Дни до старта" && /бумаге/.test(pg.line) && pg.wd.toUpperCase() === "ПН ВТ СР ЧТ ПТ СБ ВС", pg);
  await p.screenshot({ path: `${D}/9-ru-page.png` });
  const anyDay = await p.evaluate(() => [...document.querySelectorAll("[data-earlier-day]")].find((el) => !el.disabled)?.getAttribute("data-earlier-day"));
  await p.click(`[data-earlier-day="${anyDay}"]`); await wait(p, 900);
  const s = await sheet(p);
  ok(`RU sheet: «${s?.line}», «${s?.next}»`, s && s.line === "Ответь, что помнишь" && /^(Следующий день|Готово)$/.test(s.next ?? ""), s);
  if (midWeek) {
    await closeSheet(p); await p.keyboard.press("Escape"); await wait(p, 700);
    const lab = await p.evaluate(() => document.querySelector("header [data-strip-before]")?.getAttribute("aria-label"));
    ok(`RU strip: «${lab}»`, /до старта/.test(lab ?? ""), lab);
  }
  await ctx.close();
}

ok("no page errors", errs.length === 0, errs.slice(0, 5));
console.log(`\n${passes} passed, ${fails} failed`);
await b.close();
process.exit(fails ? 1 : 0);
