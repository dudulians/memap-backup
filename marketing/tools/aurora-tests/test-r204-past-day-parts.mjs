// r204 (Dec 13 2026, her notes on the phone link v203):
//  F. «когда пытаешься заполнить за прошлые дни, свайпами даёт заполнить только часть вопросов… 4 из 15, остальные
//     отмечать, клацая да/нет»: a missed day goes in parts of up to 7 (15 = 5 + 5 + 5), the header counts the whole
//     day ("Question 6 of 15"), the end of a part says "5 of 15 done" with "Keep going" (next part, swiping) and "Later";
//     the last part ends as before. A day filled only in part: its card offers "Fill in 11 more" (swiping) first.
//  D. «нет пишется не моментально, через долю секунды»: in "See or change answers" a tap lights its button at once.
//  W. «Предупреждать за 5 минут до смены занятия… вне контекста звучит как бред»: the child tries say who and what.
// EN, light. Run from marketing/tools:  MEMAP_URL=http://localhost:8087/ node aurora-tests/test-r204-past-day-parts.mjs
import { chromium } from "playwright-core";
import { mkdirSync } from "fs";
const URL = process.env.MEMAP_URL ?? "http://localhost:8087/";
const D = "./aurora-tests/work/r204"; mkdirSync(D, { recursive: true });
const b = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });
const errs = [], out = {}, fails = [];
const ok = (name, cond, info = "") => { out[name] = cond ? "ok" : `FAIL ${typeof info === "string" ? info : JSON.stringify(info)}`.slice(0, 600); if (!cond) fails.push(name); };
const IDS = ["migraine", "said-yes-when-meant-no", "felt-not-like-others", "burned-out-after-work", "argued-with-partner", "slept-enough", "outside-30min", "felt-calm", "headache", "compared-on-social", "kept-going-over-it", "switched-off-from-work", "felt-understood", "let-it-pass", "drank-alcohol"];

const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const p = await ctx.newPage(); p.on("pageerror", (e) => errs.push(e.message));
await p.goto(URL); await p.waitForTimeout(900);
// 10 days of answers; the day before yesterday missed, four days ago only 4 of 15
const seed = await p.evaluate(async (IDS) => {
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const day = (n) => iso(new Date(Date.now() + n * 864e5));
  const T = day(0), S = day(-10);
  localStorage.clear();
  const set = { memap_ui: "new", memap_links_view: "list", memap_tour_seen: "true", memap_tour_completed: "1", memap_tips_seen: JSON.stringify(["any-order"]), memap_avatar: "11_otter", memap_language: "en", memap_language_chosen: "1", memap_theme: "aurora-light", memap_discover_seen: JSON.stringify({ tour: "2026-01-01" }), memap_first_link_seen: "before", memap_remind_asked: "1", memap_remind_asked2: T, memap_fill_card_hidden: T, memap_analytics_consent: "false" };
  for (const [k, v] of Object.entries(set)) localStorage.setItem(k, v);
  const dz = await import("/src/lib/doors.ts"), st = await import("/src/lib/storage.ts"), ps = await import("/src/lib/pathSteps.ts");
  const ids = await dz.ensureTemplates(IDS);
  const at = new Date(`${S}T09:00:00`).toISOString();
  await st.saveTrackers((await st.getTrackers()).map((t) => ({ ...t, createdAt: at })));
  localStorage.setItem("memap_onboarded_at", at); localStorage.setItem("memap_path_start", S);
  localStorage.setItem("memap_door", JSON.stringify({ id: "migraine", trackerId: ids[0], contextTrackerIds: [], startedAt: S }));
  const trs = await st.getTrackers();
  const missed = day(-2), partial = day(-4);
  // the part-filled day: one whole topic step answered (it counts, gold), like hers: 4 of 15
  const firstStep = ps.questionGroups(trs)[0].ids;
  const E = [];
  for (let n = -10; n < 0; n++) {
    const d = day(n);
    if (d === missed) continue;
    const list = d === partial ? firstStep : ids;
    list.forEach((id, i) => E.push({ id: `${n}-${i}`, trackerId: id, date: d, value: i % 3 === 0, createdAt: new Date(`${d}T21:00:00`).toISOString() }));
  }
  await st.saveEntries(E);
  return { missed, partial, sizes: ps.dayParts(trs, missed).map((x) => x.length), n: trs.length, g: firstStep.length };
}, IDS);
out.seed = seed;
ok("F parts of a 15-question day are 5 + 5 + 5", JSON.stringify(seed.sizes) === "[5,5,5]", seed.sizes);
await p.reload(); await p.waitForTimeout(2600);

const subtitle = () => p.evaluate(() => [...document.querySelectorAll("p")].map((x) => x.textContent).find((s) => /^Question \d+ of \d+$/.test(s ?? "")) ?? null);
const answerNo = async (k) => {
  for (let i = 0; i < k; i++) {
    const no = p.getByRole("button", { name: /^No$/ }).first();
    if (!(await no.isVisible().catch(() => false))) return i;
    await no.click(); await p.waitForTimeout(650);
  }
  return k;
};
const endText = () => p.evaluate(() => document.body.innerText.replace(/\s+/g, " "));

// --- F1: the missed day, from its light ---
await p.evaluate((d) => document.querySelector(`.path-box [data-day="${d}"]`)?.scrollIntoView({ block: "center" }), seed.missed); await p.waitForTimeout(900);
await p.locator(`.path-box [data-day="${seed.missed}"] .path-node`).first().click(); await p.waitForTimeout(700);
await p.getByRole("button", { name: /^Fill it in$/ }).first().click(); await p.waitForTimeout(1500);
ok("F1 header counts the whole day: Question 1 of 15", (await subtitle()) === "Question 1 of 15", await subtitle());
await answerNo(4);
ok("F1 fifth question: Question 5 of 15", (await subtitle()) === "Question 5 of 15", await subtitle());
await answerNo(1); await p.waitForTimeout(900);
let t = await endText();
ok("F1 part end says 5 of 15 done", /5 of 15 done/.test(t), t.slice(0, 200));
ok("F1 part end: Keep going and Later", (await p.locator("[data-day-next]").isVisible()) && (await p.locator("[data-day-later]").isVisible()));
ok("F1 part end: no 'next step is waiting on the path'", !/waiting on the path/.test(t), t.slice(0, 200));
await p.screenshot({ path: `${D}/F1-part-end.png` });
await p.locator("[data-day-next]").click(); await p.waitForTimeout(1300);
ok("F1 next part goes on swiping: Question 6 of 15", (await subtitle()) === "Question 6 of 15", await subtitle());
await p.screenshot({ path: `${D}/F1-part2.png` });
await answerNo(5); await p.waitForTimeout(900);
ok("F1 second part end: 10 of 15 done", /10 of 15 done/.test(await endText()));
await p.locator("[data-day-next]").click(); await p.waitForTimeout(1300);
ok("F1 third part: Question 11 of 15", (await subtitle()) === "Question 11 of 15", await subtitle());
await answerNo(5); await p.waitForTimeout(900);
t = await endText();
ok("F1 last part ends as before (Done!, no Keep going)", /Done!/.test(t) && !(await p.locator("[data-day-next]").count()), t.slice(0, 200));
await p.getByRole("button", { name: /^Continue$/ }).first().click(); await p.waitForTimeout(1500);
const savedMissed = await p.evaluate(async (d) => (await (await import("/src/lib/storage.ts")).getEntries()).filter((e) => e.date === d).length, seed.missed);
ok("F1 the whole missed day is saved (15)", savedMissed === 15, String(savedMissed));

// --- F2: the day filled in part: "Fill in 11 more" first, then Later ---
await p.reload(); await p.waitForTimeout(2600);
await p.evaluate((d) => document.querySelector(`.path-box [data-day="${d}"]`)?.scrollIntoView({ block: "center" }), seed.partial); await p.waitForTimeout(900);
await p.locator(`.path-box [data-day="${seed.partial}"] .path-node`).first().click(); await p.waitForTimeout(700);
const bubble = (await p.locator(".path-bubble").innerText().catch(() => "")).replace(/\s+/g, " ");
out["F2 card"] = bubble;
ok("F2 the part-filled day is gold (counted)", await p.locator(`.path-box [data-day="${seed.partial}"] .path-node:not(.disc-empty)`).count() > 0);
ok(`F2 a part-filled day offers Fill in ${15 - seed.g} more`, new RegExp(`Fill in ${15 - seed.g} more`).test(bubble), bubble);
ok("F2 and still See or change answers", /See or change answers/.test(bubble), bubble);
await p.screenshot({ path: `${D}/F2-card.png` });
await p.locator("[data-fill-more] button").click(); await p.waitForTimeout(1500);
ok(`F2 swiping starts at Question ${seed.g + 1} of 15`, (await subtitle()) === `Question ${seed.g + 1} of 15`, await subtitle());
for (let i = 0; i < 15 && !(await p.locator("[data-day-next], [data-day-later]").count()); i++) { await answerNo(1); await p.waitForTimeout(300); }
await p.waitForTimeout(700);
const t2 = await endText();
const savedBefore = await p.evaluate(async (d) => (await (await import("/src/lib/storage.ts")).getEntries()).filter((e) => e.date === d).length, seed.partial);
ok("F2 part end counts the day", new RegExp(`${savedBefore} of 15 done`).test(t2), t2.slice(0, 160));
await p.locator("[data-day-later]").click(); await p.waitForTimeout(1500);
const savedPartial = await p.evaluate(async (d) => (await (await import("/src/lib/storage.ts")).getEntries()).filter((e) => e.date === d).length, seed.partial);
ok("F2 Later keeps what was answered", savedPartial === savedBefore && savedPartial > seed.g, String(savedPartial));
await p.locator(`.path-box [data-day="${seed.partial}"] .path-node`).first().click(); await p.waitForTimeout(700);
const bubble2 = (await p.locator(".path-bubble").innerText().catch(() => "")).replace(/\s+/g, " ");
ok(`F2 then the card offers the rest (${15 - savedPartial})`, new RegExp(`Fill in ${15 - savedPartial} more`).test(bubble2), bubble2);
await p.mouse.click(30, 420); await p.waitForTimeout(400);

// --- D: "See or change answers": a tap lights at once ---
await p.reload(); await p.waitForTimeout(2600);
await p.evaluate((d) => document.querySelector(`.path-box [data-day="${d}"]`)?.scrollIntoView({ block: "center" }), seed.partial); await p.waitForTimeout(900);
await p.locator(`.path-box [data-day="${seed.partial}"] .path-node`).first().click(); await p.waitForTimeout(700);
await p.getByRole("button", { name: /^See or change answers$/ }).click(); await p.waitForTimeout(1200);
const beforeTap = await p.evaluate(async (d) => (await (await import("/src/lib/storage.ts")).getEntries()).filter((e) => e.date === d).length, seed.partial);
const instant = await p.evaluate(async () => {
  const groups = [...document.querySelectorAll('[role="dialog"] [role="group"]')];
  const g = groups.find((x) => !x.querySelector('[aria-pressed="true"]')) ?? groups[groups.length - 1];
  const yes = g?.querySelectorAll("button")[0];
  if (!yes) return { found: false };
  const t0 = performance.now();
  yes.click();
  // React paints a tap in the microtask right after the event; the save and the Today screen under the sheet come later
  await Promise.resolve();
  const now = yes.getAttribute("aria-pressed");
  await new Promise((r) => requestAnimationFrame(() => r()));
  return { found: true, rightAfter: now, afterFrame: yes.getAttribute("aria-pressed"), ms: Math.round(performance.now() - t0) };
});
out["D tap"] = instant;
ok("D a tap lights its button right after the tap", instant.found && instant.rightAfter === "true", instant);
await p.waitForTimeout(800);
const savedAfterTap = await p.evaluate(async (d) => (await (await import("/src/lib/storage.ts")).getEntries()).filter((e) => e.date === d).length, seed.partial);
ok("D the tapped answer is saved", savedAfterTap === beforeTap + 1, `${beforeTap} -> ${savedAfterTap}`);
// quick taps on four questions in a row (CPU 4x slower, faster than the Today screen redraws): none is lost
const cdpD = await ctx.newCDPSession(p);
await cdpD.send("Emulation.setCPUThrottlingRate", { rate: 4 });
const quick = await p.evaluate(async () => {
  const groups = [...document.querySelectorAll('[role="dialog"] [role="group"]')].filter((g) => !g.querySelector('[aria-pressed="true"]')).slice(0, 4);
  const names = groups.map((g) => g.getAttribute("aria-label"));
  for (const g of groups) { g.querySelectorAll("button")[1].click(); await new Promise((r) => setTimeout(r, 60)); }
  return names.length;
});
await cdpD.send("Emulation.setCPUThrottlingRate", { rate: 1 });
await p.waitForTimeout(2500);
const savedQuick = await p.evaluate(async (d) => (await (await import("/src/lib/storage.ts")).getEntries()).filter((e) => e.date === d).length, seed.partial);
ok(`D four quick taps all saved (${quick})`, quick === 4 && savedQuick === savedAfterTap + 4, `${savedAfterTap} + ${quick} -> ${savedQuick}`);

// --- W: the child tries say who and what ---
const words = await p.evaluate(async () => {
  const en = (await import("/src/locales/en.ts")).default ?? (await import("/src/locales/en.ts")).en;
  const ru = (await import("/src/locales/ru.ts")).default ?? (await import("/src/locales/ru.ts")).ru;
  const find = (o, k) => { if (!o || typeof o !== "object") return null; if (o[k]?.change) return o[k]; for (const v of Object.values(o)) { const r = find(v, k); if (r) return r; } return null; };
  const ks = ["warnFive", "playTogether", "readTogether", "tableMeal", "kidMealTimes", "newFoodNext", "washHands"];
  return ks.map((k) => ({ k, en: find(en, k), ru: find(ru, k) }));
});
for (const w of words) {
  const all = (x) => [x?.change, x?.q, x?.today].join(" | ");
  ok(`W ${w.k} names the child (EN)`, /child/i.test(all(w.en)) && [w.en?.change, w.en?.q, w.en?.today].every((s) => /child/i.test(s ?? "")), all(w.en));
  ok(`W ${w.k} names the child (RU)`, [w.ru?.change, w.ru?.q, w.ru?.today].every((s) => /ребён/i.test(s ?? "")), all(w.ru));
}
const wf = words.find((w) => w.k === "warnFive");
ok("W no 'switching activities' / 'смены занятия'", !/switching activities/i.test(JSON.stringify(wf.en)) && !/смены занятия/i.test(JSON.stringify(wf.ru)), wf);
ok("W the 5 minutes say before what (play ends / time to go)", /play ends/.test(wf.en.change) && /игра скоро закончится/.test(wf.ru.change), wf);

await b.close();
console.log(JSON.stringify({ ...out, errs }, null, 1));
console.log(fails.length ? `FAILED ${fails.length}: ${fails.join("; ")}` : "ALL PASSED");
process.exit(fails.length ? 1 : 0);
