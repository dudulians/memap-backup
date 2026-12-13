// r203 (Dec 13 2026, her cosmetic notes on build 79):
//  P. «когда какие-то дни не пройдены и кнопки просто белые — как будто не прогрузились»: a missed day's light on the
//     path carries a pencil in the fill step's blue (in today's week and in past weeks), and in the week strip a missed
//     day has a blue number and a small blue pencil on its date (r204: no ring, her note «зелёная обводка»).
//  T. «сегодняшний день подсвечивается зелёным и выглядит как плесень»: today in the week strip is solid teal with a
//     white number (no pale teal tint, no teal glow).
// EN, light + dark. Run from marketing/tools:  MEMAP_URL=http://localhost:8087/ node aurora-tests/test-r203-day-looks.mjs
import { chromium } from "playwright-core";
const URL = process.env.MEMAP_URL ?? "http://localhost:8087/";
const b = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });
const errs = [], out = {}, fails = [];
const ok = (name, cond, info = "") => { out[name] = cond ? "ok" : `FAIL ${typeof info === "string" ? info : JSON.stringify(info)}`.slice(0, 600); if (!cond) fails.push(name); };
for (const theme of ["aurora-light", "aurora"]) {
  for (const startBack of [5, 12]) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
    const p = await ctx.newPage(); p.on("pageerror", (e) => errs.push(e.message));
    await p.goto(URL); await p.waitForTimeout(900);
    await p.evaluate(async ({ theme, startBack }) => {
      const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      const day = (n) => iso(new Date(Date.now() + n * 864e5));
      const T = day(0), S = day(-startBack);
      localStorage.clear();
      const set = { memap_ui: "new", memap_links_view: "list", memap_tour_seen: "true", memap_tour_completed: "1", memap_tips_seen: JSON.stringify(["any-order"]), memap_avatar: "11_otter", memap_language: "en", memap_language_chosen: "1", memap_theme: theme, memap_discover_seen: JSON.stringify({ tour: "2026-01-01" }), memap_first_link_seen: "before", memap_remind_asked: "1", memap_remind_asked2: T, memap_fill_card_hidden: T };
      for (const [k, v] of Object.entries(set)) localStorage.setItem(k, v);
      const dz = await import("/src/lib/doors.ts"), st = await import("/src/lib/storage.ts");
      const ids = await dz.ensureTemplates(["migraine", "slept-enough", "felt-stressed", "drank-water"]);
      const at = new Date(`${S}T09:00:00`).toISOString();
      await st.saveTrackers((await st.getTrackers()).map((t) => ({ ...t, createdAt: at })));
      localStorage.setItem("memap_onboarded_at", at); localStorage.setItem("memap_path_start", S);
      localStorage.setItem("memap_door", JSON.stringify({ id: "migraine", trackerId: ids[0], contextTrackerIds: [], startedAt: S }));
      // every other day answered: missed days in this week and (for the longer path) in a past week
      const E = []; for (let n = -startBack; n < 0; n += 2) ids.forEach((id, i) => E.push({ id: `${n}-${i}`, trackerId: id, date: day(n), value: i % 2 === 0, createdAt: new Date(`${day(n)}T21:00:00`).toISOString() }));
      await st.saveEntries(E);
    }, { theme, startBack });
    await p.reload(); await p.waitForTimeout(3500);
    const r = await p.evaluate(() => {
      const empties = [...document.querySelectorAll(".path-node.disc-empty")];
      const today = new Date(); const tIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
      const cell = document.querySelector(`[data-strip-cell="${tIso}"] [data-strip-date]`);
      const cs = cell ? getComputedStyle(cell) : null;
      const cells = [...document.querySelectorAll("[data-strip-cell]")].map((c) => ({ d: c.getAttribute("data-strip-cell"), pencil: !!c.querySelector("[data-strip-pencil] svg.lucide-pencil"), shadow: getComputedStyle(c.querySelector("[data-strip-date]")).boxShadow, bg: getComputedStyle(c.querySelector("[data-strip-date]")).backgroundColor, disabled: c.hasAttribute("disabled") }));
      return {
        empties: empties.length, withPencil: empties.filter((e) => e.querySelector("svg.lucide-pencil")).length,
        pencilColor: empties[0] ? getComputedStyle(empties[0]).color : null,
        todayBg: cs?.backgroundColor, todayColor: cs?.color, todayShadow: cs?.boxShadow, cells, tIso,
      };
    });
    const L = `${theme} ${startBack}d`;
    ok(`${L} P: every missed light has a pencil`, r.empties > 0 && r.withPencil === r.empties, r);
    ok(`${L} P: the pencil is the fill step's blue`, /rgb\((9[0-9]|1[0-9]{2}), (1[3-9][0-9]|2[0-9]{2}), (1[6-9][0-9]|2[0-9]{2})\)/.test(r.pencilColor ?? ""), r.pencilColor);
    const missedCells = r.cells.filter((c) => c.d < r.tIso && !c.disabled && !/rgb\(2(4[0-9]|5[0-5]), (1[89][0-9]|2[0-9]{2}), [0-9]+\)/.test(c.bg) && c.bg !== "rgba(0, 0, 0, 0)");
    out[`${L} strip cells`] = r.cells.map((c) => `${c.d.slice(8)} ${c.bg} ${c.shadow.slice(0, 40)}`).join(" | ");
    ok(`${L} T: today is solid teal`, /^rgb\(/.test(r.todayBg ?? "") && !/rgba/.test(r.todayBg ?? ""), r.todayBg);
    ok(`${L} T: today's number is white`, r.todayColor === "rgb(255, 255, 255)", r.todayColor);
    ok(`${L} T: no teal glow round today`, !/rgba?\((5[0-9]|6[0-9]), (1[3-6][0-9]), (1[2-5][0-9])/.test(r.todayShadow ?? ""), r.todayShadow);
    ok(`${L} P: missed strip days carry a pencil`, missedCells.length > 0 && missedCells.every((c) => c.pencil), missedCells);
    ok(`${L} P: no ring round any strip day`, r.cells.every((c) => !/inset/.test(c.shadow)), r.cells);
    ok(`${L} P: only missed days have the pencil`, r.cells.filter((c) => c.pencil).length === missedCells.length, r.cells);
    await ctx.close();
  }
}
console.log(JSON.stringify({ ...out, errs }, null, 1));
await b.close();
process.exit(fails.length || errs.length ? 1 : 0);
