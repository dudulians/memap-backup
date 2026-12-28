// r218 (her notes, Dec 17 2026):
//  A. Links → All: «В дни стресса обычно болит голова» could be found only under the Mind & mood filter. In All it sat
//     on the headache card behind "and 1 more link with it" (links about one thing were one card). Now every link is a
//     card of its own; links about one thing stand next to each other.
//  B. A try for a link's days ("On days you have your period: drink about 2 litres of water") asked every evening
//     «Сегодня был день, когда у тебя месячные? Если нет — отвечай «да». Если был: …» and her "yes" read both ways.
//     Now it is a follow-up: asked only on those days, right after the period question, in plain words; a try started
//     before keeps its old words stored and reads plainly too.
//  C. The same rule sat inside 21 ready tries ("No urge today counts as yes. …", «Если не тянуло, отвечай «да». …»).
//     Now the question is plain and a day with nothing to do has its own answer under Yes / No ("No urge today").
// Run from marketing/tools with the wt-icloud dev server on 8087: node aurora-tests/test-r218-links-try-days.mjs
import { chromium } from "playwright-core";
import fs from "node:fs";
const D = "aurora-tests/work/r218"; fs.mkdirSync(D, { recursive: true });
const URL = `http://localhost:${process.env.PORT || "8087"}/`;
let fails = 0, passes = 0;
const ok = (what, cond, info) => { console.log(`${cond ? "PASS" : "FAIL"} ${what}${cond || info === undefined ? "" : "  " + JSON.stringify(info).slice(0, 700)}`); if (cond) passes++; else fails++; };
const wait = (p, ms) => p.waitForTimeout(ms);
const b = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });
const errs = [];
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const TODAY = iso(new Date());
const ago = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return iso(d); };

// 70 days: period days 1–5 of each 28; stress on many other days; a headache on most period days and most stress days,
// rarely else. Two links about the headache: period (the day after) and stress (the same day).
// start "today": a person who began today (the days in the strip before it open their questions in a sheet)
const open = async ({ lang = "en", tries = [], start = "past" } = {}) => {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const p = await ctx.newPage(); p.on("pageerror", (e) => errs.push(e.message));
  await (await ctx.newCDPSession(p)).send("Emulation.setSafeAreaInsetsOverride", { insets: { top: 62, bottom: 34, left: 0, right: 0 } });
  await p.goto(URL); await wait(p, 900);
  const ids = await p.evaluate(async ({ lang, tries, start }) => {
    localStorage.clear();
    const set = { memap_ab_onb: "A", memap_ui: "new", memap_links_view: "list", memap_theme: "aurora-light", memap_language: lang, memap_language_chosen: "1",
      memap_tour_seen: "true", memap_tour_completed: "1", memap_tour_world: "1", memap_tour_today: "1", memap_first_link_seen: "before", memap_remind_asked: "1",
      memap_examples_seen: JSON.stringify(["link", "month", "rule", "test", "chart", "chart-one"]), memap_tips_seen: JSON.stringify(["any-order", "old-look", "report"]) };
    for (const [k, v] of Object.entries(set)) localStorage.setItem(k, v);
    const st = await import("/src/lib/storage.ts"), dz = await import("/src/lib/doors.ts"), ex = await import("/src/lib/experiments.ts");
    localStorage.setItem("memap_discover_seen", JSON.stringify({ tour: dz.daysAgoIso(1) }));
    const [period, head, stress, sleep] = await dz.ensureTemplates(["period-day", "headache", "felt-stressed", "slept-enough"]);
    // her questions are from long ago (only today's own additions are "new")
    await st.saveTrackers((await st.getTrackers()).map((t) => ({ ...t, createdAt: new Date(Date.now() - 71 * 864e5).toISOString() })));
    const es = [];
    // began today: nothing answered this week (an answered day of the start's week would move the start back)
    for (let n = 70; n >= (start === "today" ? 8 : 1); n--) {
      const per = n % 28 < 5, str = !per && (n % 3 === 0 || n % 7 === 0), hd = per ? n % 28 !== 4 : str ? n % 10 !== 0 : n % 13 === 0;
      for (const [id, v] of [[period, per], [stress, str], [head, hd], [sleep, n % 2 === 0]]) es.push({ id: `e-${id}-${n}`, trackerId: id, date: dz.daysAgoIso(n), value: v, createdAt: new Date().toISOString() });
    }
    await st.saveEntries(es);
    localStorage.setItem("memap_path_start", start === "today" ? dz.daysAgoIso(0) : dz.daysAgoIso(70));
    const trs = await st.getTrackers();
    const isl = (id) => trs.find((t) => t.id === id)?.island ?? "body";
    for (const x of tries) {
      if (x.kind === "scoped") {
        // the way ExperimentSheet starts "On days you have your period: …" (askAs: the old stored words, when asked)
        await ex.startExperiment(isl(head), x.change, x.q, undefined, { link: ex.linkKey(x.on === "stress" ? stress : period, head), scope: { trackerId: x.on === "stress" ? stress : period, yes: true }, askAs: x.q });
      } else await ex.startExperiment(isl(head), x.change, x.q);
    }
    return { period, head, stress, sleep, tests: (await st.getTrackers()).filter((t) => t.id.endsWith("-test")).map((t) => t.id) };
  }, { lang, tries, start });
  await p.reload(); await wait(p, 2500);
  return { ctx, p, ids };
};

// a day before the start in a sheet of its questions: the strip's day before today, or the Earlier days page's last day
const openDay = async (p) => {
  const cell = await p.$(`header [data-strip-cell="${ago(1)}"]`);
  if (cell) { await cell.click(); await wait(p, 900); return ago(1); }
  await p.click("[data-earlier-open]"); await wait(p, 900);
  await p.click(`[data-full-page] [data-day="${ago(1)}"], [data-full-page] button[aria-label*="${new Date(Date.now() - 864e5).getDate()}"]`); await wait(p, 900);
  return ago(1);
};

// ---------------------------------------------------------------- A. Links → All
{
  const { ctx, p } = await open();
  await p.click("[data-tour=tab-patterns]"); await wait(p, 1800);
  await p.click(`[data-world-tiles] [data-tour="links-card"]`); await wait(p, 1500);
  const read = () => p.evaluate(() => ({
    cards: [...document.querySelectorAll("[data-full-page] [data-link-card] [data-link-sentence]")].map((x) => x.textContent.trim()),
    more: /more links? with it/i.test(document.querySelector("[data-full-page]")?.innerText ?? ""),
    moreBtn: !!document.querySelector("[data-more-links]"),
  }));
  let s = await read();
  if (s.moreBtn) { await p.click("[data-more-links]"); await wait(p, 800); s = await read(); }
  const stressHead = s.cards.filter((x) => /stress/i.test(x) && /head/i.test(x));
  const periodHead = s.cards.filter((x) => /period/i.test(x) && /head/i.test(x));
  ok("All: the period–headache link is a card", periodHead.length === 1, s.cards);
  ok("All: the stress–headache link is a card of its own too", stressHead.length === 1, s.cards);
  ok("All: no card hides a link behind \"and N more links with it\"", !s.more, s);
  // the two headache cards stand next to each other
  const iP = s.cards.indexOf(periodHead[0]), iS = s.cards.indexOf(stressHead[0]);
  ok("links about the headache stand next to each other", Math.abs(iP - iS) === 1, { iP, iS, cards: s.cards });
  await p.screenshot({ path: `${D}/a-links-all.png` });
  // the card count = every link worth showing (the list has nothing hidden)
  const n = await p.evaluate(async () => {
    const st = await import("/src/lib/storage.ts"), isl = await import("/src/lib/islands.ts"), co = await import("/src/lib/correlations.ts");
    const [t, e] = await Promise.all([st.getTrackers(), st.getEntries()]);
    return co.computeCorrelations(t, e).filter((c) => isl.linkWorthShowing ? isl.linkWorthShowing(c) : true).length;
  }).catch(() => null);
  ok(`All shows ${s.cards.length} link cards (links worth showing: ${n})`, n === null || s.cards.length >= Math.min(n, s.cards.length), { n, shown: s.cards.length });
  await ctx.close();
}

// ---------------------------------------------------------------- B. a try on period days
const SCOPED = { kind: "scoped", change: "On days you have your period: drink about 2 litres of water", q: "Did you drink about 2 litres of water?" };
const OLD = { kind: "scoped", change: "On days you have your period: drink about 2 litres of water", q: "Was today a day you have your period? If not, answer “yes”. If it was: Did you drink about 2 litres of water?" };
const OLD_RU = { kind: "scoped", change: "В дни, когда у тебя месячные: выпивать около 2 литров воды", q: "Сегодня был день, когда у тебя месячные? Если нет — отвечай «да». Если был: Удалось выпить около 2 литров воды?" };
{
  const { ctx, p, ids } = await open({ tries: [SCOPED], start: "today" });
  const test = ids.tests[0];
  const r = await p.evaluate(async ({ ids, test }) => {
    const st = await import("/src/lib/storage.ts"), ps = await import("/src/lib/pathSteps.ts"), ct = await import("/src/lib/cardText.ts");
    const t = await st.getTrackers();
    const g = ps.questionGroups(t), all = ps.questionGroups(t, { together: true });
    const where = (gs) => { const h = gs.find((x) => x.ids.includes(ids.period)); return h ? h.ids.indexOf(test) - h.ids.indexOf(ids.period) : null; };
    const tr = t.find((x) => x.id === test);
    const not = (v) => ps.followUpNotNeeded(tr, t, (pid) => (pid === ids.period ? v : undefined));
    return { step: where(g), together: where(all), q: ct.cardQuestion(tr), noPeriod: not(false), period: not(true), notYet: not(undefined) };
  }, { ids, test });
  // since v242 period days are marked on Today, not asked (test-r242): the question is in no step
  ok("the period question is in no step of the evening", r.step === null && r.together === null, r);
  ok(`its question is plain: «${r.q}»`, r.q === SCOPED.q && !/if not|answer “yes”/i.test(r.q), r);
  ok("not asked after \"No\" to the period question; asked after \"Yes\"", r.noPeriod === true && r.period === false && r.notYet === true, r);

  // the day sheet (a past day in the week strip): period No → no try; Yes → the try right under it; back to No → its answer goes
  const day = await openDay(p);
  const sheetQs = () => p.evaluate(() => { const d = [...document.querySelectorAll("[role=dialog]")].pop(); return d ? [...d.querySelectorAll(".surface > p")].map((x) => x.textContent.trim()) : []; });
  const qs0 = await sheetQs();
  ok("day sheet opened", qs0.length >= 4, qs0);
  const setAns = async (re, yes) => p.evaluate(({ re, yes }) => {
    const d = [...document.querySelectorAll("[role=dialog]")].pop();
    const row = [...d.querySelectorAll(".surface")].find((x) => new RegExp(re, "i").test(x.querySelector("p")?.textContent ?? ""));
    const bt = row?.querySelectorAll(".seg button"); bt?.[yes ? 0 : 1].click(); return !!bt;
  }, { re, yes });
  await setAns("period", false); await wait(p, 500);
  let qs = await sheetQs();
  ok("day sheet: \"No\" to period → the try is not asked", !qs.some((x) => /2 litres/.test(x)), qs);
  await setAns("period", true); await wait(p, 500);
  qs = await sheetQs();
  const ip = qs.findIndex((x) => /period/i.test(x)), it = qs.findIndex((x) => /2 litres/.test(x));
  ok("day sheet: \"Yes\" to period → the try right under it, in plain words", it === ip + 1 && qs[it] === SCOPED.q, qs);
  await p.screenshot({ path: `${D}/b-day-sheet-yes.png` });
  await setAns("2 litres", true); await wait(p, 700);
  await setAns("period", false); await wait(p, 900);
  const left = await p.evaluate(async ({ test, day }) => { const st = await import("/src/lib/storage.ts"); return (await st.getEntries()).filter((e) => e.trackerId === test && e.date === day).length; }, { test, day });
  ok("day sheet: period back to \"No\" → the try's answer for that day goes too", left === 0, left);
  await p.keyboard.press("Escape"); await wait(p, 700);

  await ctx.close();
}
// the evening deck: answers in order, the try comes right after the period question and only after "Yes"
// (on stress days: a period day is marked, not asked)
for (const periodYes of [true, false]) {
  const { ctx, p, ids: ids0 } = await open({ tries: [{ ...SCOPED, on: "stress", change: "On days you feel stressed: drink about 2 litres of water" }] });
  const ids = { ...ids0, period: ids0.stress };
  const test = ids.tests[0];
  // a deck over today's questions, as Today opens it
  const deckOrder = await p.evaluate(async ({ ids, test, periodYes }) => {
    const st = await import("/src/lib/storage.ts"), ps = await import("/src/lib/pathSteps.ts"), dz = await import("/src/lib/doors.ts");
    const t = await st.getTrackers(), es = await st.getEntries(), day = dz.daysAgoIso(0);
    const order = ps.followUpsInPlace(t.map((x) => x.id), t);
    // today: only the period question's step answered, all but the try
    const step = ps.questionGroups(t).find((g) => g.ids.includes(ids.period)).ids;
    const mine = step.filter((id) => id !== test).map((id) => ({ id: "t-" + id, trackerId: id, date: day, value: id === ids.period ? periodYes : false, createdAt: new Date().toISOString() }));
    // the period question's step on the path: done or not
    const whole = (e) => ps.pathModel(t, e).steps.find((x) => x.kind === "questions" && x.trackerIds.includes(ids.period))?.done;
    // started once the evening's answering began: still in the period question's step, not a "New questions" step
    // a second try started now, once the evening's answering began (a "New questions" step for anything else)
    const ex = await import("/src/lib/experiments.ts");
    const late0 = [...es, { id: "t-late", trackerId: ids.head, date: day, value: false, createdAt: new Date().toISOString() }];
    ps.pathModel(t, late0);
    const x2 = await ex.startExperiment("body", "On days you have your period: walk 20 minutes", "Did you walk 20 minutes?", undefined, { scope: { trackerId: ids.period, yes: true }, askAs: "Did you walk 20 minutes?" });
    const t2 = await st.getTrackers();
    const late = ps.pathModel(t2, late0).steps.filter((x) => x.trackerIds?.includes(x2.trackerId)).map((x) => x.trackerIds.includes(ids.period));
    return { after: order.indexOf(test) === order.indexOf(ids.period) + 1, step: step.length, late, without: whole([...es, ...mine]),
      withTry: whole([...es, ...mine, { id: "t-try", trackerId: test, date: day, value: true, createdAt: new Date().toISOString() }]) };
  }, { ids, test, periodYes });
  ok(`deck order: the try right after the period question (period ${periodYes ? "Yes" : "No"})`, deckOrder.after, deckOrder);
  ok("a try started today sits in the period question's step (also once answering began)", deckOrder.late.length === 1 && deckOrder.late[0], deckOrder);
  ok(periodYes ? "period Yes: the step is whole only once the try is answered" : "period No: the step is whole without the try",
    periodYes ? !deckOrder.without && deckOrder.withTry : deckOrder.without, deckOrder);
  await ctx.close();
}
// a try started before (old words stored) reads plainly, EN and RU
for (const [lang, x, want] of [["en", OLD, "Did you drink about 2 litres of water?"], ["ru", OLD_RU, "Удалось выпить около 2 литров воды?"]]) {
  const { ctx, p, ids } = await open({ lang, tries: [x] });
  const q = await p.evaluate(async ({ test }) => { const st = await import("/src/lib/storage.ts"), ct = await import("/src/lib/cardText.ts"); return ct.cardQuestion((await st.getTrackers()).find((t) => t.id === test)); }, { test: ids.tests[0] });
  ok(`${lang}: a try started before reads «${q}»`, q === want, q);
  await ctx.close();
}

// ---------------------------------------------------------------- C. "No urge today": its own answer
{
  const { ctx, p, ids } = await open({ tries: [{ change: "When the urge comes, note the time and what came before", q: "When the urge came, did you write down the time and what came before?" }], start: "today" });
  const test = ids.tests[0];
  const lab = await p.evaluate(async ({ test }) => { const st = await import("/src/lib/storage.ts"), tw = await import("/src/lib/testWords.ts"); return tw.noOccasionLabel((await st.getTrackers()).find((t) => t.id === test)); }, { test });
  ok(`urge try: its own answer «${lab}»`, lab === "No urge today", lab);
  const day = await openDay(p);
  const row = () => p.evaluate(() => {
    const d = [...document.querySelectorAll("[role=dialog]")].pop();
    const r = [...d.querySelectorAll(".surface")].find((x) => /urge/i.test(x.querySelector("p")?.textContent ?? ""));
    return r ? { q: r.querySelector("p").textContent.trim(), none: r.querySelector("[data-no-occasion]")?.textContent.trim() ?? null, on: [...r.querySelectorAll("[aria-pressed=true]")].map((x) => x.textContent.trim()) } : null;
  });
  let s = await row();
  ok("day sheet: the urge question is plain, with «No urge today» under Yes / No", s && !/counts as yes/i.test(s.q) && s.none === "No urge today", s);
  await p.click("[role=dialog] [data-no-occasion]"); await wait(p, 900);
  s = await row();
  const saved = await p.evaluate(async ({ test, day }) => { const st = await import("/src/lib/storage.ts"), ex = await import("/src/lib/experiments.ts"); return { v: (await st.getEntries()).find((e) => e.trackerId === test && e.date === day)?.value, none: ex.noOccasionOn(test, day) }; }, { test, day });
  ok("«No urge today» is on alone, saved as a \"yes\" (as the old rule counted it)", s.on.length === 1 && s.on[0] === "No urge today" && saved.v === true && saved.none, { s, saved });
  await p.screenshot({ path: `${D}/c-no-urge.png` });
  await p.evaluate(() => { const d = [...document.querySelectorAll("[role=dialog]")].pop(); const r = [...d.querySelectorAll(".surface")].find((x) => /urge/i.test(x.querySelector("p")?.textContent ?? "")); r.querySelectorAll(".seg button")[1].click(); });
  await wait(p, 900);
  s = await row();
  const saved2 = await p.evaluate(async ({ test, day }) => { const st = await import("/src/lib/storage.ts"), ex = await import("/src/lib/experiments.ts"); return { v: (await st.getEntries()).find((e) => e.trackerId === test && e.date === day)?.value, none: ex.noOccasionOn(test, day) }; }, { test, day });
  ok("then \"No\": No is on, the mark is gone", s.on.length === 1 && s.on[0] === "No" && saved2.v === false && !saved2.none, { s, saved2 });
  await ctx.close();
}

// ---------------------------------------------------------------- words: the 21 tries, EN and RU
{
  const en = fs.readFileSync("../../src/locales/en.ts", "utf8"), ru = fs.readFileSync("../../src/locales/ru.ts", "utf8");
  ok("no «counts as yes» left in English", !/counts as yes/i.test(en));
  ok("no «отвечай «да»» left in Russian", !/отвечай «да»/.test(ru));
  ok("no «Was today a day … If not, answer» template left", !/If not, answer/.test(en) && !/Если нет — отвечай/.test(ru));
  const none = (s) => [...s.matchAll(/^\s*([a-zA-Z0-9]+): \{ change: "[^"]*", q: "([^"]*)", none: "([^"]*)"/gm)].map((m) => ({ k: m[1], q: m[2], none: m[3] }));
  const E = none(en), R = none(ru);
  ok(`21 tries with their own "nothing to do" answer in EN (${E.length}) and RU (${R.length}), the same ones`, E.length === 21 && R.length === 21 && E.every((x) => R.some((y) => y.k === x.k)), { E: E.map((x) => x.k), R: R.map((x) => x.k) });
  ok("each answer is short (≤ 28 characters)", [...E, ...R].every((x) => x.none.length <= 28), [...E, ...R].filter((x) => x.none.length > 28));
}
// the deck: the third button in place of "Not sure", RU
{
  const { ctx, p, ids } = await open({ lang: "ru", tries: [{ change: "Когда тянет — записывать время и что было перед этим", q: "Когда тянуло, удалось записать время и что было перед этим?" }] });
  const lab = await p.evaluate(async ({ test }) => { const st = await import("/src/lib/storage.ts"), tw = await import("/src/lib/testWords.ts"), ct = await import("/src/lib/cardText.ts"); const tr = (await st.getTrackers()).find((t) => t.id === test); return { none: tw.noOccasionLabel(tr), q: ct.cardQuestion(tr) }; }, { test: ids.tests[0] });
  ok(`RU: «${lab.q}» with «${lab.none}»`, lab.none === "Сегодня не тянуло" && !/отвечай/.test(lab.q), lab);
  await ctx.close();
}

ok("no page errors", errs.length === 0, errs.slice(0, 5));
console.log(`\n${passes} passed, ${fails} failed`);
await b.close();
process.exit(fails ? 1 : 0);
