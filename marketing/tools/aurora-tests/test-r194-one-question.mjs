// r194 (her notes on 2.0.1, Dec 6 2026).
//  A. «Был убран телефон за час до сна?» and «Был экран за час до сна?» both asked: the try "Put the phone away an hour
//     before bed" made its own question, then the sleep tip offered the library one. One check now (askedIds) for every
//     place that offers a question as new, and a try of a change she already asks watches that question.
//     Sweep: every ready change of IDEA_MEASURES, EN and RU titles, covers its library questions.
//  B. A new day starts with today's questions even in the morning, marked "you can change them tonight"; the day of
//     onboarding keeps the old rule. Answered before the evening: the evening reminder asks to check the answers.
// Run from marketing/tools:  MEMAP_URL=http://localhost:8087/ node aurora-tests/test-r194-one-question.mjs
import { chromium } from "playwright-core";
import { mkdirSync } from "fs";
const URL = process.env.MEMAP_URL ?? "http://localhost:8080/";
const D = `./aurora-tests/work/r194`; mkdirSync(D, { recursive: true });
const b = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });
const errs = [], out = {}, fails = [];
const ok = (name, cond, info = "") => { out[name] = cond ? "ok" : `FAIL ${typeof info === "string" ? info : JSON.stringify(info)}`.slice(0, 700); if (!cond) fails.push(name); };
const SEED = { memap_ui: "new", memap_tour_seen: "true", memap_tour_completed: "1", memap_tour_world: "1", memap_tour_today: "1", memap_language_chosen: "true", memap_theme: "aurora-light", memap_first_link_seen: "before", memap_tips_seen: JSON.stringify(["any-order"]), memap_ab_onb: "A" };
const at = (hhmm) => new Date(`2026-12-07T${hhmm}:00+04:00`);
const page = async (lang, time) => {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, timezoneId: "Asia/Dubai", locale: lang === "ru" ? "ru-RU" : "en-US" });
  const p = await ctx.newPage(); p.on("pageerror", (e) => errs.push(`${lang} ${time}: ${e.message}`));
  await p.clock.setFixedTime(at(time));
  return { ctx, p };
};

// ---------- A. one question, not two (logic, both languages) ----------
{
  const { ctx, p } = await page("en", "10:00");
  await p.goto(URL); await p.waitForTimeout(1500);
  const r = await p.evaluate(async () => {
    const nt = await import("/src/lib/nearTwins.ts"), ad = await import("/src/lib/alreadyDoing.ts"), dz = await import("/src/lib/doors.ts");
    const o = await import("/src/lib/observeTips.ts"), h = await import("/src/lib/hunches.ts"), lp = await import("/src/components/LinkParts.tsx");
    const i18n = (await import("/src/lib/i18n.ts")).default;
    const lib = (id, n = 1) => { const f = dz.findTemplate(id); return { id: `${n}-${id}-1`, title: f.template.title, questionText: f.template.questionText, category: f.template.category, answerType: "boolean", problemWhen: f.template.problemWhen, cluster: f.clusterId, archived: false, createdAt: "2026-11-01T09:00:00.000Z" }; };
    const tryQ = (k, lng) => ({ id: `${Date.now()}-test`, title: i18n.t(`experiment.idea.${k}.change`, { lng }), questionText: i18n.t(`experiment.idea.${k}.q`, { lng }), category: "Curious", answerType: "boolean", problemWhen: "no", archived: false, createdAt: "2026-12-01T09:00:00.000Z" });
    // 1. the sweep: every ready change's try question covers what measures it
    const sweep = [];
    for (const [k, ids] of Object.entries(ad.IDEA_MEASURES)) for (const lng of ["en", "ru"]) {
      const asked = nt.askedIds([tryQ(k, lng)]);
      const miss = ids.filter((x) => !asked.has(x));
      if (miss.length) sweep.push(`${k}/${lng}: ${miss.join(",")}`);
    }
    // a change on a link's days asks only some days: it covers nothing by its idea (its words still may: phone + bed)
    const scoped = nt.askedIds([{ ...tryQ("walk20", "en"), title: `On days with a headache: ${i18n.t("experiment.idea.walk20.change", { lng: "en" }).toLowerCase()}` }]);
    // an ended try (archived) covers nothing
    const ended = nt.askedIds([{ ...tryQ("phoneAway", "ru"), archived: true }]);
    // 2. her own typed words
    const named = (s) => [...nt.namedBy(s)];
    const words = { ru: named("Телефон перед сном?"), en: named("Scrolling my phone in bed?"), kids: named("Экраны за час до сна детей"), day: named("Много в телефоне днём?") };
    // 3. the tip about sleep, 30 days, someone who asks about sleep and tries "phone away"
    const tips = (T) => { localStorage.removeItem("memap_observe_tip"); const seen = []; for (let i = 0; i < 30; i++) { const d = new Date(2026, 11, 7 + i); const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; const x = o.tipForToday(T, iso); if (x) { seen.push(x.tip.templateId); o.markTip(x.tip.id, "later"); } } return [...new Set(seen)]; };
    const sleep = lib("slept-enough");
    const tipsWith = tips([sleep, tryQ("phoneAway", "ru")]), tipsWithout = tips([sleep]);
    // 4. "Guess the cause": suspects for her sleep question
    const sus = (T) => h.suspectsFor(sleep, T).filter((s) => s.kind === "template").map((s) => s.template.id);
    const susWith = sus([sleep, tryQ("phoneAway", "en")]), susWithout = sus([sleep]);
    // 5. "Not sure" under a link and "what else to watch"
    const tracked = [...lp.trackedTemplates([sleep, tryQ("phoneAway", "en")])];
    // 6. a try of a change she already asks: which question it watches
    const screens = lib("screens-before-bed", 2);
    const watch = ad.measuringQuestion("phoneAway", [sleep, screens])?.id ?? null;
    const watchNone = ad.measuringQuestion("phoneAway", [sleep]);
    const watchArchived = ad.measuringQuestion("phoneAway", [{ ...screens, archived: true }]);
    return { n: Object.keys(ad.IDEA_MEASURES).length, sweep, scoped: scoped.has("walked-a-lot"), ended: ended.has("screens-before-bed"), words, tipsWith, tipsWithout, susWith, susWithout, tracked, watch, screensId: screens.id, watchNone, watchArchived };
  });
  out.sweepSize = `${r.n} changes × 2 languages`;
  ok("A1 every try question covers its library questions (EN+RU)", r.sweep.length === 0, r.sweep);
  ok("A1 a change on a link's days covers nothing", !r.scoped);
  ok("A1 an ended try covers nothing", !r.ended);
  ok("A2 own words: «Телефон перед сном?» = screens before bed", r.words.ru.includes("screens-before-bed"), r.words);
  ok("A2 own words: 'Scrolling my phone in bed?' = screens before bed", r.words.en.includes("screens-before-bed"), r.words);
  ok("A2 own words: a child's screens or the phone by day are not it", !r.words.kids.length && !r.words.day.length, r.words);
  ok("A3 sleep tip never offers screens before bed during the phone try", !r.tipsWith.includes("screens-before-bed"), r.tipsWith);
  ok("A3 (control) without the try it does", r.tipsWithout.includes("screens-before-bed"), r.tipsWithout);
  ok("A4 guess the cause: no screens-before-bed as a new question during the try", !r.susWith.includes("screens-before-bed"), r.susWith);
  out.A4control = r.susWithout.includes("screens-before-bed") ? "without the try it is a suspect" : "not a suspect of sleep anyway";
  ok("A5 link 'Not sure' knows the try's question", r.tracked.includes("screens-before-bed"), r.tracked);
  ok("A6 phone-away try watches her screens question", r.watch === r.screensId, r);
  ok("A6 no such question / archived: a new one as before", r.watchNone === null && r.watchArchived === null, r);
  await ctx.close();
}

// ---------- A7. the try sheet itself: no second question (EN + RU) ----------
const seedDays = async (p, lang, { startedDaysAgo = 12, answerToday = false } = {}) => p.evaluate(async ({ lang, SEED, startedDaysAgo, answerToday }) => {
  localStorage.clear();
  for (const [k, v] of Object.entries({ ...SEED, memap_language: lang })) localStorage.setItem(k, v);
  const dz = await import("/src/lib/doors.ts"), st = await import("/src/lib/storage.ts");
  localStorage.setItem("memap_path_start", dz.daysAgoIso(startedDaysAgo));
  // last weeks' reports already opened (else the report waits first, a rule of its own)
  localStorage.setItem("memap_week_chests", JSON.stringify({ 0: { openedAt: dz.daysAgoIso(6), lines: [], reward: "shell" }, 1: { openedAt: dz.daysAgoIso(1), lines: [], reward: "shell" } }));
  const [sleep, screens, calm] = await dz.ensureTemplates(["slept-enough", "screens-before-bed", "felt-calm"]);
  localStorage.setItem("memap_door", JSON.stringify({ id: "sleep", trackerId: sleep, contextTrackerIds: [screens, calm], startedAt: dz.daysAgoIso(startedDaysAgo) }));
  const E = [];
  for (let d = startedDaysAgo === 0 ? 1 : 1; d <= Math.max(1, startedDaysAgo); d++) {
    E.push({ id: `s${d}`, trackerId: sleep, date: dz.daysAgoIso(d), value: d % 5 !== 0 }); // sleeps enough most nights: not lit, so "What to try" opens the picker
    E.push({ id: `p${d}`, trackerId: screens, date: dz.daysAgoIso(d), value: d % 4 !== 0 }); // screens most nights
    E.push({ id: `c${d}`, trackerId: calm, date: dz.daysAgoIso(d), value: d % 2 === 0 });
  }
  if (answerToday) for (const [i, id] of [sleep, screens, calm].entries()) E.push({ id: `t${i}`, trackerId: id, date: dz.daysAgoIso(0), value: true });
  await st.saveEntries(E);
  return { sleep, screens, calm };
}, { lang, SEED, startedDaysAgo, answerToday });

for (const lang of ["en", "ru"]) {
  const { ctx, p } = await page(lang, "10:00");
  await p.goto(URL); await p.waitForTimeout(900);
  const ids = await seedDays(p, lang);
  await p.reload(); await p.waitForTimeout(2200);
  await p.evaluate(() => window.dispatchEvent(new CustomEvent("memap-switch-tab", { detail: { tab: "patterns" } }))); await p.waitForTimeout(1400);
  await p.evaluate((id) => window.dispatchEvent(new CustomEvent("memap-open-thing", { detail: { id } })), ids.sleep); await p.waitForTimeout(2000);
  const btn = p.locator("[data-thing-try]");
  if (!(await btn.count())) { fails.push(`A7 ${lang}: no "What to try" on the sleep page`); await ctx.close(); continue; }
  await btn.first().click(); await p.waitForTimeout(1500);
  const W = await p.evaluate(async () => { const i18n = (await import("/src/lib/i18n.ts")).default; return { change: i18n.t("experiment.idea.phoneAway.change"), q: i18n.t("experiment.idea.phoneAway.q"), start: i18n.t("experiment.start") }; });
  const row = p.getByRole("dialog").last().getByRole("button", { name: W.change });
  if (!(await row.count())) { fails.push(`A7 ${lang}: "${W.change}" not offered`); await p.screenshot({ path: `${D}/${lang}-a7-no-idea.png` }); await ctx.close(); continue; }
  await row.first().click(); await p.waitForTimeout(600);
  await p.screenshot({ path: `${D}/${lang}-a7-try-sheet.png` });
  const sheet = await p.evaluate(() => ([...document.querySelectorAll("[role=dialog]")].pop()?.innerText ?? "").replace(/\s+/g, " "));
  const screensQ = await p.evaluate(async (id) => { const st = await import("/src/lib/storage.ts"), ct = await import("/src/lib/cardText.ts"); return ct.cardQuestion((await st.getTrackers()).find((x) => x.id === id)); }, ids.screens);
  ok(`A7 ${lang} the sheet says it will ask her screens question`, sheet.includes(screensQ) && !sheet.includes(W.q), { screensQ, sheet: sheet.slice(-260) });
  const before = await p.evaluate(async () => (await (await import("/src/lib/storage.ts")).getTrackers()).length);
  await p.getByRole("dialog").last().getByRole("button", { name: new RegExp(`^${W.start}$`, "i") }).last().click(); await p.waitForTimeout(1200);
  const after = await p.evaluate(async () => ({ n: (await (await import("/src/lib/storage.ts")).getTrackers()).length, x: (await import("/src/lib/experiments.ts")).runningExperiments() }));
  const x = after.x[after.x.length - 1];
  ok(`A7 ${lang} no second question; the try watches "screens", done = no screens`, after.n === before && x?.trackerId === ids.screens && x?.same === true && x?.doneWhen === false, { before, after: after.n, x });
  await p.screenshot({ path: `${D}/${lang}-a7-started.png` });
  await ctx.close();
}

// ---------- B. the morning ----------
for (const lang of ["en", "ru"]) {
  // B1. day 13 at 09:00: today's questions first, marked
  {
    const { ctx, p } = await page(lang, "09:00");
    await p.goto(URL); await p.waitForTimeout(900);
    await seedDays(p, lang);
    const m = await p.evaluate(async () => { const ps = await import("/src/lib/pathSteps.ts"), st = await import("/src/lib/storage.ts"); const pm = ps.pathModel(await st.getTrackers(), await st.getEntries()); return pm.steps.map((s) => ({ kind: s.kind, done: s.done, early: !!s.early, tonight: !!s.tonight })); });
    const first = m.find((s) => !s.done);
    ok(`B1 ${lang} 09:00: the first thing to do is today's questions, marked`, first?.kind === "questions" && first.early && !first.tonight, m);
    await p.reload(); await p.waitForTimeout(2600);
    const W = await p.evaluate(async () => { const i18n = (await import("/src/lib/i18n.ts")).default; return { sub: i18n.t("path.earlySub"), hint: i18n.t("path.earlyHint") }; });
    const today = await p.evaluate(() => document.body.innerText.replace(/\s+/g, " "));
    ok(`B1 ${lang} Today shows "${W.sub}"`, today.includes(W.sub), today.slice(0, 400));
    await p.screenshot({ path: `${D}/${lang}-b1-morning-path.png` });
    await ctx.close();
  }
  // B2. the day of onboarding at 09:00: today's wait for the evening, as before
  {
    const { ctx, p } = await page(lang, "09:00");
    await p.goto(URL); await p.waitForTimeout(900);
    await seedDays(p, lang, { startedDaysAgo: 0 });
    const m = await p.evaluate(async () => { const ps = await import("/src/lib/pathSteps.ts"), st = await import("/src/lib/storage.ts"); const pm = ps.pathModel(await st.getTrackers(), await st.getEntries()); return pm.steps.map((s) => ({ kind: s.kind, done: s.done, early: !!s.early, tonight: !!s.tonight })); });
    const qs = m.filter((s) => s.kind === "questions" && !s.done);
    ok(`B2 ${lang} onboarding day: today's questions still wait for the evening`, qs.length > 0 && qs.every((s) => s.tonight && !s.early), m);
    await ctx.close();
  }
  // B3. 18:00: no mark
  {
    const { ctx, p } = await page(lang, "18:00");
    await p.goto(URL); await p.waitForTimeout(900);
    await seedDays(p, lang);
    const m = await p.evaluate(async () => { const ps = await import("/src/lib/pathSteps.ts"), st = await import("/src/lib/storage.ts"); const pm = ps.pathModel(await st.getTrackers(), await st.getEntries()); return pm.steps.filter((s) => s.kind === "questions").map((s) => ({ early: !!s.early, tonight: !!s.tonight })); });
    ok(`B3 ${lang} 18:00: plain evening questions`, m.length > 0 && m.every((s) => !s.early && !s.tonight), m);
    await ctx.close();
  }
  // B4. answered at 09:00, reminder at 21:00: a check reminder tonight; at 18:00 it stays; a noon reminder: none
  {
    const { ctx, p } = await page(lang, "09:00");
    await p.goto(URL); await p.waitForTimeout(900);
    await seedDays(p, lang, { answerToday: true });
    const plan = (time) => p.evaluate(async (time) => { const n = await import("/src/lib/notifications.ts"); return (await n.reminderPlan({ enabled: true, time, thresholdAlerts: false })).slice(0, 2).map((x) => ({ at: x.schedule.at.toString(), title: x.title, body: x.body, kind: x.extra?.kind })); }, time);
    const morning = await plan("21:00"), noon = await plan("12:00");
    const W = await p.evaluate(async () => { const i18n = (await import("/src/lib/i18n.ts")).default; return { title: i18n.t("notifications.checkTitle"), body: i18n.t("notifications.checkBody") }; });
    ok(`B4 ${lang} answered in the morning → tonight's reminder asks to check`, morning[0]?.kind === "evening_check" && morning[0].title === W.title && morning[0].at.includes("Dec 07 2026 21:00") && morning[1]?.kind === "evening", morning);
    ok(`B4 ${lang} a noon reminder: no check push today`, noon[0]?.kind === "evening" && !noon[0].at.includes("Dec 07"), noon);
    await p.clock.setFixedTime(at("18:00"));
    const evening = await plan("21:00");
    ok(`B4 ${lang} rebuilt at 18:00 it stays a check`, evening[0]?.kind === "evening_check", evening);
    // the tap opens today's answers
    await p.reload(); await p.waitForTimeout(2600);
    await p.evaluate(() => window.dispatchEvent(new Event("memap-check-today"))); await p.waitForTimeout(1200);
    const dlg = await p.evaluate(() => ([...document.querySelectorAll("[role=dialog]")].pop()?.innerText ?? "").replace(/\s+/g, " "));
    ok(`B4 ${lang} the tap opens today's answers`, dlg.length > 20, dlg.slice(0, 200));
    await p.screenshot({ path: `${D}/${lang}-b4-check-sheet.png` });
    await ctx.close();
  }
  // B5. not answered: the usual evening reminder
  {
    const { ctx, p } = await page(lang, "09:00");
    await p.goto(URL); await p.waitForTimeout(900);
    await seedDays(p, lang);
    const r = await p.evaluate(async () => { const n = await import("/src/lib/notifications.ts"); return (await n.reminderPlan({ enabled: true, time: "21:00", thresholdAlerts: false }))[0]?.extra?.kind; });
    ok(`B5 ${lang} not answered: the usual reminder`, r === "evening", r);
    await ctx.close();
  }
}

console.log(JSON.stringify({ fails, errs, out }, null, 1));
await b.close();
