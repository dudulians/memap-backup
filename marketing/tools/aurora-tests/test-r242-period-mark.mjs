// r242 (her note, Dec 28 2026): the push of "On days you have your period: drink about 2 litres of water" came every day
// of the month, and "Did you have your period today?" was asked every evening. Now period days are marked on Today
// (started / ended), MeMap fills the days in, and the period's own questions, tries and pushes come only on those days.
// Run from marketing/tools: PORT=8089 node aurora-tests/test-r242-period-mark.mjs   (one part: PART=ui, PART=logic)
import { chromium } from "playwright-core";
import fs from "node:fs";
const D = "aurora-tests/work/r242"; fs.mkdirSync(D, { recursive: true });
const URL = `http://localhost:${process.env.PORT || "8087"}/`, PART = process.env.PART || "all";
let fails = 0, passes = 0;
const ok = (what, cond, info) => { console.log(`${cond ? "PASS" : "FAIL"} ${what}${cond || info === undefined ? "" : "  " + JSON.stringify(info).slice(0, 600)}`); if (cond) passes++; else fails++; };
const b = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });
const errs = [];
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const ago = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return iso(d); };
/** last: how many days ago the last period ended (null = none ever); qs: the questions; tries: water (scoped), warmPad */
const open = async ({ lang = "en", theme = "aurora-light", last = 20, qs = ["period-day", "period-symptoms", "headache", "felt-stressed", "slept-enough"], tries = [], ui = "new", width = 390 } = {}) => {
  const ctx = await b.newContext({ viewport: { width, height: 844 }, deviceScaleFactor: 1.5, hasTouch: true, isMobile: true });
  const p = await ctx.newPage(); p.on("pageerror", (e) => errs.push(e.message));
  await (await ctx.newCDPSession(p)).send("Emulation.setSafeAreaInsetsOverride", { insets: { top: 62, bottom: 34, left: 0, right: 0 } });
  await p.goto(URL); await p.waitForTimeout(700);
  await p.evaluate(async ({ lang, theme, last, qs, tries, ui }) => {
    localStorage.clear();
    const set = { memap_ab_onb: "A", memap_ui: ui, memap_theme: theme, memap_language: lang, memap_language_chosen: "1", memap_tour_seen: "true", memap_tour_completed: "1", memap_tour_world: "1", memap_tour_today: "1", memap_first_link_seen: "before", memap_remind_asked: "1", memap_tips_seen: JSON.stringify(["any-order", "old-look", "report"]), memap_playful_asked: "1" };
    for (const [k, v] of Object.entries(set)) localStorage.setItem(k, v);
    const i18n = (await import("/src/lib/i18n.ts")).default; await i18n.changeLanguage(lang);
    const st = await import("/src/lib/storage.ts"), dz = await import("/src/lib/doors.ts"), ex = await import("/src/lib/experiments.ts");
    localStorage.setItem("memap_discover_seen", JSON.stringify({ tour: dz.daysAgoIso(1) }));
    const ids = await dz.ensureTemplates(qs);
    await st.saveTrackers((await st.getTrackers()).map((t) => ({ ...t, createdAt: new Date(Date.now() - 71 * 864e5).toISOString() })));
    // answered every evening the old way: a yes or a no for each day
    const es = []; for (let n = 70; n >= 1; n--) ids.forEach((id, i) => {
      const per = last !== null && n >= last && (n - last) % 28 < 5;
      if (qs[i] === "period-symptoms") { if (per) es.push({ id: `e-${i}-${n}`, trackerId: id, date: dz.daysAgoIso(n), value: n % 2 === 0 }); return; }
      es.push({ id: `e-${i}-${n}`, trackerId: id, date: dz.daysAgoIso(n), value: qs[i] === "period-day" ? per : (n * 7 + i) % 3 === 0 });
    });
    await st.saveEntries(es); localStorage.setItem("memap_path_start", dz.daysAgoIso(70));
    const id = (q) => ids[qs.indexOf(q)];
    for (const x of tries) {
      const change = x === "warmPad" ? i18n.t("experiment.idea.warmPad.change") : i18n.t("experiment.onDays", { when: lang === "ru" ? "у тебя месячные" : "you have your period", change: lang === "ru" ? "пить около 2 литров воды" : "drink about 2 litres of water" });
      if (x === "warmPad") await ex.startExperiment("body", change, i18n.t("experiment.idea.warmPad.q"), undefined, {});
      else await ex.startExperiment("body", change, "Did you drink about 2 litres of water?", undefined, { link: ex.linkKey(id("period-day"), id("headache")), scope: { trackerId: id("period-day"), yes: true }, askAs: "Did you drink about 2 litres of water?" });
      const run = ex.runningExperiments(); await ex.setExperimentRemind(run[run.length - 1].id, "23:58");
    }
  }, { lang, theme, last, qs, tries, ui });
  await p.reload(); await p.waitForSelector("[data-week-strip]", { timeout: 15000 }).catch(() => {}); await p.waitForTimeout(1200);
  return { ctx, p };
};
/** what the app knows now: the period's answers, tonight's questions, pushes of the tries, the streak */
const read = (p) => p.evaluate(async () => {
  const st = await import("/src/lib/storage.ts"), pm = await import("/src/lib/periodMark.ts"), ps = await import("/src/lib/pathSteps.ts"), nt = await import("/src/lib/notifications.ts"), tp = await import("/src/lib/answerPhrases.ts"), ex = await import("/src/lib/experiments.ts"), ep = await import("/src/lib/eveningPath.ts");
  const trackers = await st.getTrackers(), entries = await st.getEntries();
  const q = pm.periodQuestion(trackers), key = (id) => { const t = trackers.find((x) => x.id === id); return id.endsWith("-test") ? "try" : tp.templateIdOf(t) ?? t?.title; };
  const m = ps.pathModel(trackers, entries);
  return {
    vals: Object.fromEntries(entries.filter((e) => e.trackerId === q?.id).map((e) => [e.date, e.value])),
    asked: m.steps.filter((s) => s.kind === "questions").flatMap((s) => s.trackerIds).map(key),
    pushes: nt.tryPlan(entries).map((x) => ({ d: `${x.schedule.at.getFullYear()}-${String(x.schedule.at.getMonth() + 1).padStart(2, "0")}-${String(x.schedule.at.getDate()).padStart(2, "0")}`, body: x.body, title: x.title })),
    counted: ps.countedDays(trackers, entries).length, state: pm.periodState(trackers, entries), streak: m.streak,
    days: ex.runningExperiments().map((x) => ex.experimentDay(x)), entries: entries.length,
  };
});
/** "Did your period start?" on Today */
const asks = (p) => p.evaluate(() => document.querySelector("[data-period-ask]")?.textContent.trim() ?? null);
const cal = async (p) => { await p.evaluate(() => window.dispatchEvent(new Event("memap-open-period"))); await p.waitForSelector("[data-period-cell]"); await p.waitForTimeout(700); };
const tapDay = async (p, day) => { while (!(await p.$(`[data-period-cell="${day}"]`))) { await p.click("[data-period-prev]"); await p.waitForTimeout(250); } await p.click(`[data-period-cell="${day}"]`); await p.waitForTimeout(800); };
const back = async (p) => { await p.keyboard.press("Escape"); await p.waitForTimeout(700); };
const mark = async (p, day) => { await cal(p); await tapDay(p, day); await back(p); };
const title = (p) => p.textContent("[data-period-title]");
const shot = (p, n) => p.screenshot({ path: `${D}/${n}.png` });

const ui = async () => {
  const { ctx, p } = await open({ lang: "ru", tries: ["water"] });
  let r = await read(p);
  ok("not expected yet: nothing about it on Today", (await asks(p)) === null, await asks(p));
  ok("no period now: neither the period, nor its pain, nor the try is asked", !r.asked.some((x) => ["period-day", "period-symptoms", "try"].includes(x)) && r.asked.length === 3, r.asked);
  ok("no period now: no water push at all", r.pushes.length === 0, r.pushes);
  await cal(p); await shot(p, "1-calendar-ru");
  ok("the calendar says around when the next one is", /Примерно через 4 дня/.test(await title(p)), await title(p));
  await tapDay(p, ago(1)); r = await read(p); await shot(p, "2-marked-ru");
  ok("yesterday tapped: day 2", (await title(p)) === "Месячные · день 2", await title(p));
  ok("both days are period days", r.vals[ago(1)] === true && r.vals[ago(0)] === true && r.vals[ago(2)] === false, r.vals);
  ok("a period day: the pain question and the try are asked, the period isn't", r.asked.includes("period-symptoms") && r.asked.includes("try") && !r.asked.includes("period-day"), r.asked);
  ok("the water push: today and the next 3 days, up to the usual 5", r.pushes.length === 4 && r.pushes[0].d === ago(0) && r.pushes[3].d === ago(-3), r.pushes);
  ok("the push says the step, nothing about a period", r.pushes.every((x) => /литр/.test(x.body) && !/месячн/i.test(x.body + x.title)), r.pushes);
  await tapDay(p, ago(0)); r = await read(p);
  ok("today taken off: over, no push, no question", r.vals[ago(0)] === false && r.vals[ago(1)] === true && r.pushes.length === 0 && !r.asked.includes("try"), [r.vals, r.pushes.length, r.asked]);
  await tapDay(p, ago(0)); r = await read(p);
  ok("today put back: it goes on", r.vals[ago(0)] === true && r.state.open, r.state);
  await back(p);
  ok("while it goes on: a drop on its days, no button", (await p.$$("[data-strip-drop]")).length >= 1 && (await asks(p)) === null);
  await shot(p, "3-today-on-ru");
  await cal(p); await tapDay(p, ago(1)); await tapDay(p, ago(0)); r = await read(p);
  ok("both taken off: as if it never was", r.vals[ago(1)] === false && r.vals[ago(0)] === false && r.pushes.length === 0, r.vals);
  await tapDay(p, ago(53)); r = await read(p);
  ok("an old day next to marked ones: one tap, one day", Object.values(r.vals).filter(Boolean).length === 11, Object.values(r.vals).filter(Boolean).length);
  await ctx.close();
  // around the expected day: Today asks
  const e = await open({ lang: "ru", last: 25 });
  ok("expected yesterday: Today asks", (await asks(e.p)) === "Месячные начались?", await asks(e.p));
  await shot(e.p, "4-asks-ru"); await e.p.click("[data-period-ask]"); await e.p.waitForTimeout(800); await shot(e.p, "5-ask-sheet-ru");
  await e.p.click("[data-period-not-yet]"); await e.p.waitForTimeout(800);
  ok("Not yet: Today is quiet", (await asks(e.p)) === null);
  await e.p.evaluate((d) => localStorage.setItem("memap_period_notyet", d), ago(2)); await e.p.reload(); await e.p.waitForSelector("[data-period-ask]", { timeout: 15000 }).catch(() => {});
  ok("two days later it asks again", (await asks(e.p)) !== null);
  await e.p.click("[data-period-ask]"); await e.p.waitForTimeout(600); await e.p.click(`[data-period-day="${ago(1)}"]`); await e.p.waitForTimeout(1000);
  r = await read(e.p);
  ok("answered there: day 2, the question is gone", r.state.day === 2 && r.state.today && (await asks(e.p)) === null, r.state);
  await e.ctx.close();
};
const looks = async () => {
  for (const [lang, theme, width] of [["en", "aurora-light", 390], ["en", "aurora", 390], ["ru", "aurora", 320]]) {
    const { ctx, p } = await open({ lang, theme, width, tries: ["water"] });
    await cal(p); await tapDay(p, ago(1)); await shot(p, `6-calendar-${lang}-${theme}-${width}`);
    ok(`${lang} ${theme} ${width}: nothing wider than the screen`, await p.evaluate(() => { const c = document.querySelector("[data-period-calendar]"); return c.scrollWidth <= c.clientWidth && [...c.querySelectorAll("button, p, h2")].every((x) => x.getBoundingClientRect().right <= innerWidth); }));
    await p.evaluate(() => { document.querySelector("[data-period-calendar]").scrollTop = 9999; }); await p.waitForTimeout(400); await shot(p, `7-year-${lang}-${theme}-${width}`);
    await ctx.close();
  }
};
const logic = async () => {
  const all = [
    async () => { // the usual length is over
      const { ctx, p } = await open({ last: 25, tries: ["water"] });
      // started 5 days ago, usual 5 days: day 6 today
      const pre = await read(p);
      await cal(p); await tapDay(p, ago(5)); let r = await read(p);
      ok("the calendar marks the usual five days, also over an old no", [5, 4, 3, 2, 1].every((n) => r.vals[ago(n)] === true), r.vals);
      await p.click("[data-period-undo]"); await p.waitForTimeout(900); r = await read(p);
      ok("Undo: the old answers are back", [5, 4, 3, 2, 1].every((n) => r.vals[ago(n)] === false), r.vals);
      await back(p); await p.evaluate(async (d) => (await import("/src/lib/periodMark.ts")).startPeriod(d), ago(5)); await p.waitForTimeout(900);
      r = await read(p);
      ok("back-dated start fills its days", [5, 4, 3, 2, 1].every((n) => r.vals[ago(n)] === true), r.vals);
      ok("answers and counted days are not lost", r.counted >= pre.counted, [pre.counted, r.counted]);
      // tomorrow-like state: today unknown
      await p.evaluate(async (d) => { const st = await import("/src/lib/storage.ts"), pm = await import("/src/lib/periodMark.ts"); const q = pm.periodQuestion(await st.getTrackers()); const raw = JSON.parse(localStorage.getItem("memap_entries")); localStorage.setItem("memap_entries", JSON.stringify(raw.filter((e) => !(e.trackerId === q.id && e.date === d)))); }, ago(0));
      await p.reload(); await p.waitForTimeout(3000);
      r = await read(p);
      ok("day 6 is not assumed: tonight asks", r.vals[ago(0)] === undefined && r.state.ask && r.asked.includes("period-day"), [r.state, r.asked]);
      ok("no push for a day nobody confirmed", r.pushes.length === 0, r.pushes);
      await p.evaluate(() => window.dispatchEvent(new Event("memap-open-session"))); await p.waitForTimeout(1500); 
      const seen = [];
      for (let i = 0; i < 8; i++) { const text = await p.evaluate(() => document.querySelector("[role=dialog], [data-daily-session]")?.innerText ?? document.body.innerText); seen.push(text); if (/still going/.test(text)) break; const no = await p.$('button:has-text("No")'); if (!no) break; await no.click(); await p.waitForTimeout(700); }
      await shot(p, "7-still-going-en");
      ok("the card asks: Is your period still going?", seen.some((x) => /Is your period still going\?/.test(x)), seen.map((x) => x.slice(0, 120)));
      await ctx.close();
    },
    async () => { // the warm pad from a question's plan
      const { ctx, p } = await open({ tries: ["warmPad"] });
      let r = await read(p);
      ok("warm pad: no push and no question outside a period", r.pushes.length === 0 && !r.asked.includes("try"), [r.pushes, r.asked]);
      await mark(p, ago(0)); r = await read(p);
      ok("warm pad: 5 pushes from the first day", r.pushes.length === 5 && r.asked.includes("try"), [r.pushes, r.asked]);
      ok("warm pad: nothing about a period on the lock screen", r.pushes.every((x) => !/period/i.test(x.body + x.title)), r.pushes);
      ok("warm pad: its first counted day", r.days[0] === 1, r.days);
      await ctx.close();
    },
    async () => { // an update in the middle of a period: answered yes the last 2 evenings
      const { ctx, p } = await open({ last: 0 + 1, tries: ["water"] });
      const r = await read(p);
      ok("update mid-period or right after: no crash", !!r.state.start, r.state);
      ok("update: every day answered before still counts", r.counted >= 70, r.counted);
      await ctx.close();
    },
    async () => { // only the period to ask about
      const { ctx, p } = await open({ qs: ["period-day", "period-symptoms"], tries: ["warmPad"] });
      let r = await read(p);
      ok("only period questions: still asked in the evening", r.asked.includes("period-day"), r.asked);
      ok("only period questions: no push of the try outside a period either", r.pushes.length === 0, r.pushes);
      await mark(p, ago(0)); r = await read(p);
      ok("only period questions: a push for each day once it started", r.pushes.length === 5, r.pushes);
      await ctx.close();
    },
    async () => { // a try for heavy flow days or any other link keeps its fourteen days
      const { ctx, p } = await open();
      const n = await p.evaluate(async () => { const st = await import("/src/lib/storage.ts"), ex = await import("/src/lib/experiments.ts"), nt = await import("/src/lib/notifications.ts"); const tr = (await st.getTrackers()).find((t) => /stress/i.test(t.title)); await ex.startExperiment("body", "On days you feel stressed: walk 20 minutes", "Did you walk 20 minutes?", undefined, { scope: { trackerId: tr.id, yes: true }, askAs: "Did you walk 20 minutes?" }); await ex.setExperimentRemind(ex.runningExperiments()[0].id, "23:58"); return nt.tryPlan(await st.getEntries()).length; });
      ok("a try for stressful days is as before", n === 14, n);
      await ctx.close();
    },
    async () => { // water every day, alone and next to water on period days
      const { ctx, p } = await open({ last: 20 });
      const add = (change, scoped) => p.evaluate(async ({ change, scoped }) => { const st = await import("/src/lib/storage.ts"), ex = await import("/src/lib/experiments.ts"), pm = await import("/src/lib/periodMark.ts"); const q = pm.periodQuestion(await st.getTrackers()); const x = await ex.startExperiment("body", change, "Did you drink about 2 litres of water?", undefined, scoped ? { scope: { trackerId: q.id, yes: true }, askAs: "Did you drink about 2 litres of water?" } : {}); await ex.setExperimentRemind(x.id, "23:58"); return (await import("/src/lib/testWords.ts")).busyIdeas().has("water"); }, { change, scoped });
      await add("Drink about 2 litres of water", false);
      let r = await read(p);
      ok("water every day: 14 pushes, no period needed", r.pushes.length === 14, r.pushes.length);
      await add("On days you have your period: drink about 2 litres of water", true);
      await mark(p, ago(0)); r = await read(p);
      ok("both at once in a period: one push a day, not two", r.pushes.length === 14 && new Set(r.pushes.map((x) => x.d)).size === 14, r.pushes.map((x) => x.d));
      await ctx.close();
      const two = await open({ last: 20, tries: ["water"] });
      ok("water for period days runs: the same water isn't offered again", await two.p.evaluate(async () => (await import("/src/lib/testWords.ts")).busyIdeas().has("water")));
      await two.ctx.close();
    },
    async () => { // nothing about a period
      const { ctx, p } = await open({ qs: ["headache", "felt-stressed", "slept-enough"] });
      ok("no period question: nothing on Today", (await asks(p)) === null);
      await ctx.close();
    },
    async () => { // only the pain question
      const { ctx, p } = await open({ qs: ["period-symptoms", "headache", "felt-stressed"], last: 20 });
      await mark(p, ago(0)); const r = await read(p);
      ok("only the pain question: a start makes the period day and today asks about pain", r.vals[ago(0)] === true && r.asked.includes("period-symptoms") && !r.asked.includes("period-day"), [r.vals, r.asked]);
      await ctx.close();
    },
    async () => { // no answers for the rest of the month are filled as "no" on answered days
      const { ctx, p } = await open({ last: 20 });
      await p.evaluate(async (d) => { const st = await import("/src/lib/storage.ts"), pm = await import("/src/lib/periodMark.ts"); const tr = await st.getTrackers(), q = pm.periodQuestion(tr), o = tr.find((x) => x.id !== q.id && !/period/i.test(x.title)); await st.saveEntries([...(await st.getEntries()), { id: "x1", trackerId: o.id, date: d, value: false }]); }, ago(0));
      const r = await read(p);
      ok("an answered day without the mark is a day without a period", r.vals[ago(0)] === false, r.vals[ago(0)]);
      await ctx.close();
    },
  ];
  // one after another: many pages at once run out of memory here. ONLY=1,2 runs those scenes (counted from 1)
  const only = process.env.ONLY?.split(",").map(Number);
  for (const [i, run] of all.entries()) if (!only || only.includes(i + 1)) await run();
};
/** her task (Dec 28 2026): "I had my period two weeks ago, where do I mark it?", only by taps, from every place it is looked for */
const find = async () => {
  for (const [lang, from] of [["ru", "today"], ["en", "you"], ["ru", "day"], ["en", "days"], ["ru", "world"]].filter((x) => !process.env.FROM || process.env.FROM === x[1])) {
    const { ctx, p } = await open({ lang, last: null, qs: from === "you" ? ["headache", "felt-stressed", "slept-enough"] : undefined });
    if (from === "today") {
      ok("nothing marked yet: Today leads to it in words", (await asks(p)) === "Отметить прошлые месячные", await asks(p)); await shot(p, "a1-today-ru");
      await p.tap("[data-period-ask]");
    }
    if (from === "you") { await p.getByRole("button", { name: "You", exact: true }).first().tap(); await p.waitForTimeout(1000); ok("not tracked yet: the row is there too", !!(await p.$("[data-you-period]"))); await p.tap("[data-you-period] button"); }
    if (from === "day") {
      // up the path: the earlier weeks, that day, its answers
      const weeks = p.getByRole("button", { name: /Прошлых недель/ }).first(); await weeks.scrollIntoViewIfNeeded(); await weeks.tap(); await p.waitForTimeout(900);
      const node = p.locator(`[data-day="${ago(14)}"] button`).first(); await node.scrollIntoViewIfNeeded(); await p.waitForTimeout(500); await node.tap(); await p.waitForTimeout(900);
      const more = p.getByRole("button", { name: "Посмотреть или изменить ответы" }).first(); if (await more.count()) { await more.tap(); await p.waitForTimeout(1000); }
      const link = await p.$("[data-day-period]"); ok("the past day itself leads to the calendar", !!link); await shot(p, "a5-day-ru"); if (!link) { await ctx.close(); continue; } await link.scrollIntoViewIfNeeded(); await link.tap();
    }
    if (from === "days") {
      await p.evaluate(() => window.dispatchEvent(new CustomEvent("memap-switch-tab", { detail: { tab: "patterns" } }))); await p.waitForTimeout(1500);
      const c = p.getByRole("button", { name: /My days/ }); await c.first().scrollIntoViewIfNeeded(); await c.first().tap(); await p.waitForTimeout(1500);
      await p.locator("[data-days-period]").scrollIntoViewIfNeeded(); await shot(p, "a6-mydays-en"); await p.tap("[data-days-period]");
    }
    if (from === "world") {
      await p.getByRole("button", { name: "Мир" }).last().tap(); await p.waitForTimeout(2500); await shot(p, "w1-world-ru");
      ok("its own card in the World, in words", /Календарь месячных/.test(await p.textContent("[data-world-period]")) && (await p.textContent("[data-world-period-line]")) === "Отметить прошлые месячные");
      await p.tap("[data-world-period]");
    }
    await p.waitForSelector("[data-period-cell]", { timeout: 6000 }); await p.waitForTimeout(800); if (from === "today") await shot(p, "a2-calendar-ru");
    ok(`${from}: the calendar says what to tap`, /когда начались|the day it started/.test(await p.textContent("[data-period-line]")));
    const d = ago(14); if (!(await p.$(`[data-period-cell="${d}"]`))) { await p.tap("[data-period-prev]"); await p.waitForTimeout(400); }
    await p.tap(`[data-period-cell="${d}"]`); await p.waitForTimeout(900); const r = await read(p); if (from === "today") await shot(p, "a3-marked-ru");
    ok(`${from}: one tap marks five days and says so`, [14, 13, 12, 11, 10].every((n) => r.vals[ago(n)] === true) && !r.vals[ago(9)] && /Отмечено|Marked/.test(await p.textContent("[data-period-line]")), r.vals);
    await back(p); if (from === "world") { await p.waitForTimeout(900); await shot(p, "w2-world-after-ru"); ok("marked: the card says around when the next one is", /^Следующие около \d+ /.test(await p.textContent("[data-world-period-line]")), await p.textContent("[data-world-period-line]")); }
    if (from === "today") { ok("marked: Today is quiet", (await asks(p)) === null); await shot(p, "a4-today-after-ru"); }
    await ctx.close();
  }
  if (!process.env.FROM || process.env.FROM === "cards") for (const [lang, theme, width, qs] of [["en", "aurora-light", 390], ["ru", "aurora", 320], ["en", "aurora-light", 390, ["headache", "felt-stressed", "slept-enough"]]]) {
    const { ctx, p } = await open({ lang, theme, width, last: 5, ...(qs ? { qs } : {}) });
    await p.evaluate(() => window.dispatchEvent(new CustomEvent("memap-switch-tab", { detail: { tab: "patterns" } }))); await p.waitForTimeout(2800); await shot(p, `w3-${lang}-${width}${qs ? "-none" : ""}`);
    ok(`${lang} ${width}${qs ? " not tracked: no card" : ": the card fits"}`, await p.evaluate((none) => { const c = document.querySelector("[data-world-period]"); if (none) return !c; return !!c && c.getBoundingClientRect().right <= innerWidth && [...c.querySelectorAll("span")].every((x) => x.scrollWidth <= x.clientWidth + 1); }, !!qs));
    await ctx.close();
  }
  if (process.env.FROM && process.env.FROM !== "small") return;
  const { ctx, p } = await open({ lang: "ru", last: null, theme: "aurora", width: 320 });
  await p.tap("[data-period-ask]"); await p.waitForSelector("[data-period-forgot]"); await p.waitForTimeout(700); await shot(p, "a7-calendar-ru-320");
  ok("320: nothing wider than the screen", await p.evaluate(() => [...document.querySelectorAll("[data-period-calendar] button, [data-period-calendar] p, [data-period-calendar] h2")].every((x) => x.getBoundingClientRect().right <= innerWidth && x.getBoundingClientRect().left >= 0)));
  await p.locator("[data-period-forgot]").scrollIntoViewIfNeeded(); await p.tap("[data-period-forgot]"); await p.waitForTimeout(900);
  ok("I don't remember: Today is quiet for a week", (await asks(p)) === null);
  await p.evaluate((d) => localStorage.setItem("memap_period_notyet", d), ago(7)); await p.reload(); await p.waitForSelector("[data-period-ask]", { timeout: 15000 }).catch(() => {}); ok("a week later it is back", (await asks(p)) !== null);
  await ctx.close();
};
if (PART === "all" || PART === "find") await find();
if (PART === "all" || PART === "ui") await ui();
if (PART === "all" || PART === "looks") await looks();
/** whoever didn't pick the period at the start: Settings → "Period calendar"; the first day marked turns it on */
const later = async () => {
  const { ctx, p } = await open({ lang: "ru", theme: "aurora", qs: ["headache", "felt-stressed", "slept-enough"] });
  await p.evaluate(() => window.dispatchEvent(new CustomEvent("memap-open-you"))); await p.waitForTimeout(900);
  ok("not tracked: the row is in the avatar's sheet too", !!(await p.$("[data-you-period]")));
  await p.getByRole("button", { name: /^(Settings|Настройки)$/ }).last().click(); await p.waitForTimeout(1200);
  await p.locator("[data-period-open]").scrollIntoViewIfNeeded(); await p.click("[data-period-open]"); await p.waitForSelector("[data-period-cell]"); await p.waitForTimeout(700); await shot(p, "8-empty-ru");
  ok("only looking adds no question", (await p.evaluate(async () => (await (await import("/src/lib/storage.ts")).getTrackers()).length)) === 3);
  await tapDay(p, ago(40)); let r = await read(p);
  ok("a day 40 days ago: five days are marked, the next is expected in 16", Object.values(r.vals).filter(Boolean).length === 5 && /16/.test(await title(p)), [r.vals, await title(p)]);
  await back(p);
  ok("the period isn't asked in the evening", !r.asked.includes("period-day") && r.asked.length === 3, r.asked);
  await p.evaluate(() => window.dispatchEvent(new CustomEvent("memap-open-you"))); await p.waitForTimeout(1200); await shot(p, "9-you-ru");
  ok("tracked: the row is in the avatar's sheet and opens the calendar", !!(await p.$("[data-you-period]")));
  await p.click("[data-you-period] button"); await p.waitForSelector("[data-period-cell]", { timeout: 5000 });
  await ctx.close();
};
/** the first start with "Period" picked: on now since yesterday, or not now */
const first = async () => {
  await Promise.all([["en", "yes"], ["ru", "no"], ["ru", "unsure"]].map(async ([lang, now]) => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }); const p = await ctx.newPage(); p.on("pageerror", (e) => errs.push(e.message));
    await p.clock.install({ time: (() => { const d = new Date(); d.setHours(19, 5, 0, 0); return d; })() });
    await p.goto(URL); await p.waitForTimeout(700);
    await p.evaluate((l) => { localStorage.clear(); for (const [k, v] of Object.entries({ memap_ab_onb: "A", memap_language: l, memap_language_chosen: "1", memap_theme: "aurora-light" })) localStorage.setItem(k, v); }, lang);
    await p.reload();
    const tap = async (re) => { await p.locator(".onb").getByRole("button", { name: re }).last().click({ timeout: 20000 }); await p.waitForTimeout(500); };
    await tap(/^(Get started|Начать)/); await tap(/^(Continue|Дальше)/); await tap(/bothering me|повторяется и мешает/); await tap(/^(Health|Здоровье)/); await tap(/^(Period|Месячные)$/); await tap(/^(Continue|Дальше)/);
    await p.click(`[data-period-now-is=${now === "yes" ? "yes" : "no"}]`);
    if (now === "unsure") await p.click("[data-period-unsure]");
    if (now === "no") { ok("not now: Start waits for the last one", await p.locator(".onb").getByRole("button", { name: /^Начать/ }).last().isDisabled()); while (!(await p.$(`[data-period-cell="${ago(20)}"]`))) { await p.click("[data-period-prev]"); await p.waitForTimeout(200); } await p.click(`[data-period-cell="${ago(20)}"]`); }
    if (now === "yes") {
      ok("on now: Start waits for the first day", await p.locator(".onb").getByRole("button", { name: /^Start/ }).last().isDisabled());
      await p.click(`[data-period-from="${ago(1)}"]`);
    }
    await p.waitForTimeout(300);
    ok(`first start, ${now}: what happens next is said`, (await p.textContent("[data-period-next]")).includes({ yes: "counts the days", no: "MeMap спросит, начались ли", unsure: "иногда будет спрашивать" }[now]));
    await tap(/^(Start|Начать)/); await p.waitForTimeout(1500);
    const r = await read(p);
    ok(`first start, ${now}: saved as said`, now === "yes" ? r.vals[ago(1)] && r.vals[ago(0)] && r.asked.length === 2 && !r.asked.includes("period-day") : r.asked.join() === "felt-stressed" && Object.values(r.vals).filter(Boolean).length === (now === "no" ? 5 : 0), [r.vals, r.asked]);
    ok(`first start, ${now}: no button on Today`, (await asks(p)) === null);
    await ctx.close();
  }));
};
/** only the calendar, no questions (v248): from the first start, and by archiving everything else */
const only = async () => {
  const W = process.env.WAY;
  if (!W || W === "start") {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1.5, hasTouch: true, isMobile: true }); const p = await ctx.newPage(); p.on("pageerror", (e) => errs.push(e.message));
    await p.goto(URL); await p.waitForTimeout(700);
    await p.evaluate(() => { localStorage.clear(); for (const [k, v] of Object.entries({ memap_ab_onb: "A", memap_language: "ru", memap_language_chosen: "1", memap_theme: "aurora-light" })) localStorage.setItem(k, v); });
    await p.reload();
    const tap = async (re) => { await p.locator(".onb").getByRole("button", { name: re }).last().click({ timeout: 20000 }); await p.waitForTimeout(500); };
    await tap(/^Начать/); await tap(/^Дальше/); await tap(/повторяется и мешает/); await tap(/^Здоровье/); await tap(/^Месячные$/); await tap(/^Дальше/);
    await p.click("[data-period-now-is=no]"); while (!(await p.$(`[data-period-cell="${ago(14)}"]`))) { await p.click("[data-period-prev]"); await p.waitForTimeout(200); } await p.click(`[data-period-cell="${ago(14)}"]`);
    await p.click("[data-period-only-is=yes]"); await p.waitForTimeout(500); await shot(p, "o1-start");
    ok("only the calendar: no question is shown, nothing is promised to be asked", !(await p.$("[data-onb-in-ten], [data-onb-offer], [data-period-next]")) && /Без вопросов/.test(await p.textContent("[data-period-only-line]")));
    await tap(/^Начать/); await p.waitForSelector("[data-period-calendar=today]", { timeout: 9000 }); await p.waitForTimeout(1500); await shot(p, "o2-today");
    let r = await read(p);
    ok("Today is the calendar, five days are marked", Object.values(r.vals).filter(Boolean).length === 5 && !(await p.$("[data-week-strip], .tour")), r.vals);
    ok("nothing is asked", r.asked.length === 0, r.asked);
    const pushes = () => p.evaluate(async () => (await (await import("/src/lib/notifications.ts")).reminderPlan({ enabled: true, time: "21:00" })).length);
    ok("no evening reminders", (await pushes()) === 0);
    await p.click(`[data-period-cell="${ago(14)}"]`); await p.waitForTimeout(700); ok("a day comes off on Today itself", (await read(p)).vals[ago(14)] === false); await p.click("[data-period-undo]"); await p.waitForTimeout(700);
    await p.reload(); await p.waitForSelector("[data-period-calendar=today]", { timeout: 9000 }); await p.waitForTimeout(3500); await shot(p, "o3-today-again");
    ok("opened again: the same, no tour, no call to the World", !(await p.$(".tour, [data-world-ready], [data-today-next]")));
    await p.evaluate(() => window.dispatchEvent(new CustomEvent("memap-switch-tab", { detail: { tab: "patterns" } }))); await p.waitForTimeout(3500); await shot(p, "o4-world");
    await p.evaluate(() => window.dispatchEvent(new CustomEvent("memap-switch-tab", { detail: { tab: "cards" } }))); await p.waitForTimeout(900);
    await p.evaluate(async () => { await (await import("/src/lib/doors.ts")).ensureTemplates(["headache"]); window.dispatchEvent(new Event("memap-trackers-changed")); }); await p.waitForTimeout(1500);
    ok("a question added: Today asks it, reminders are back", !(await p.$("[data-period-calendar=today]")) && (await read(p)).asked.join() === "headache" && (await pushes()) > 0, (await read(p)).asked);
    await ctx.close();
  }
  if (!W || W === "archive") for (const [lang, theme, width] of [["en", "aurora", 320], ["ru", "aurora-light", 390]]) {
    const { ctx, p } = await open({ lang, theme, width });
    await p.evaluate(async () => { const st = await import("/src/lib/storage.ts"), tp = await import("/src/lib/answerPhrases.ts"); await st.saveTrackers((await st.getTrackers()).map((t) => (tp.templateIdOf(t) === "period-day" ? t : { ...t, archived: true }))); window.dispatchEvent(new Event("memap-trackers-changed")); });
    await p.reload(); await p.waitForSelector("[data-period-calendar=today]", { timeout: 9000 }); await p.waitForTimeout(1500); await shot(p, `o5-${lang}-${width}`);
    ok(`${lang} ${width}: the rest archived, Today is the calendar, fits`, await p.evaluate(() => { const m = document.querySelector("main"); return m.scrollWidth <= m.clientWidth + 1; }) && (await read(p)).asked.length === 0);
    await ctx.close();
  }
  if (!W || W === "empty") {
    const { ctx, p } = await open({ lang: "ru", last: null, qs: ["headache"] });
    await p.evaluate(async () => { const st = await import("/src/lib/storage.ts"); await st.saveTrackers([]); await st.saveEntries([]); }); await p.reload(); await p.waitForSelector("[data-empty-period]"); await p.waitForTimeout(900); await shot(p, "o6-empty");
    await p.click("[data-empty-period]"); await p.waitForSelector("[data-period-cell]"); await p.waitForTimeout(700); await p.click(`[data-period-calendar=page] [data-period-cell="${ago(0)}"]`); await p.waitForTimeout(900); await p.getByRole("button", { name: "Назад" }).first().click(); await p.waitForTimeout(1200); await shot(p, "o7-from-empty");
    ok("from an empty app: marked in the calendar, Today became it", !!(await p.$("[data-period-calendar=today]")) && (await read(p)).asked.length === 0);
    await ctx.close();
  }
};
if (PART === "all" || PART === "only") await only();
if (PART === "all" || PART === "logic") await logic();
if (PART === "all" || PART === "later") await later();
if (PART === "all" || PART === "first") await first();
ok("no page errors", errs.length === 0, errs);
console.log(`${passes} passed, ${fails} failed`);
await b.close(); process.exit(fails ? 1 : 0);
