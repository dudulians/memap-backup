// v208 (Dec 14 2026, her note): "Reset all data" on a phone with test data brought her days back from iCloud
// ("Your days are here, from your iCloud"); only the second reset cleared. Now such a phone asks plainly:
// "Back to my days" (this phone only, iCloud comes back) or "Delete everything, iCloud too". A phone without test
// data keeps the one red button, which clears the phone and iCloud at once.
// Walks it through the real Settings screens with a fake iCloud (the same fake as test-icloud-sync.mjs).
// Run from marketing/tools with the worktree's dev server up:  MEMAP_URL=http://localhost:8087/ node aurora-tests/test-r208-reset-test-data.mjs
import { chromium } from "playwright-core";

const URL = process.env.MEMAP_URL || "http://localhost:8087/";
const OUT = "./aurora-tests/work/r208";
const fs = await import("node:fs"); fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });

const results = [];
const check = (name, ok, info = "") => { results.push({ name, ok: !!ok }); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${info ? "  — " + info : ""}`); };
const errors = [];

let cloud;
const doc = () => (cloud.data ? JSON.parse(cloud.data) : null);
const cloudEntries = () => doc()?.keys?.memap_entries?.i?.length ?? 0;

const device = async (name) => {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  await ctx.route(/^https?:\/\/(?!localhost)/, (r) => r.abort());
  await ctx.exposeBinding("__cloudStatus", () => ({ state: "available", account: "acct-1" }));
  await ctx.exposeBinding("__cloudGet", () => (cloud.data ? { data: cloud.data, tag: cloud.tag } : null));
  await ctx.exposeBinding("__cloudPut", (_s, data, tag) => {
    if ((cloud.tag ?? null) !== (tag ?? null)) return { ok: false };
    cloud.data = data; cloud.tag = `t${++cloud.n}`; return { ok: true, tag: cloud.tag };
  });
  await ctx.addInitScript(() => {
    window.__memapFakeCloud = { status: () => window.__cloudStatus(), get: () => window.__cloudGet(), put: (d, t) => window.__cloudPut(d, t) };
  });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(`${name}: ${e.message}`));
  return { ctx, page };
};

// a person with ten days, English, onboarding done
const seed = (p) => p.evaluate(async () => {
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const day = (n) => iso(new Date(Date.now() + n * 864e5));
  const S = day(-10);
  localStorage.clear();
  const set = { memap_ui: "new", memap_links_view: "list", memap_tour_seen: "true", memap_tour_completed: "1", memap_tips_seen: JSON.stringify(["any-order"]), memap_avatar: "11_otter", memap_language: "en", memap_language_chosen: "1", memap_theme: "aurora-light", memap_discover_seen: JSON.stringify({ tour: "2026-01-01" }), memap_first_link_seen: "before", memap_remind_asked: "1", memap_remind_asked2: day(0), memap_fill_card_hidden: day(0), memap_analytics_consent: "false" };
  for (const [k, v] of Object.entries(set)) localStorage.setItem(k, v);
  const dz = await import("/src/lib/doors.ts"), st = await import("/src/lib/storage.ts");
  const ids = await dz.ensureTemplates(["felt-stressed", "slept-enough"]);
  localStorage.setItem("memap_path_start", S);
  const E = [];
  for (let n = -10; n < 0; n++) ids.forEach((id, i) => E.push({ id: `${n}-${i}`, trackerId: id, date: day(n), value: (i + n) % 3 === 0 }));
  await st.saveEntries(E);
  const sync = await import("/src/lib/sync/index.ts");
  await sync.syncNow(); await sync.syncNow();
  return E.length;
});
// what the owner tools do: test data on this phone, never sent to iCloud
const putTestData = (p) => p.evaluate(async () => {
  const m = await import("/src/lib/sync/index.ts");
  m.pauseSyncForTestData();
  const all = JSON.parse(localStorage.getItem("memap_entries") || "[]");
  localStorage.setItem("memap_entries", JSON.stringify(all.map((e) => ({ ...e, value: !e.value, id: `test-${e.id}` }))));
});
const entriesHere = (p) => p.evaluate(() => JSON.parse(localStorage.getItem("memap_entries") || "[]").length);
const trackersHere = (p) => p.evaluate(() => JSON.parse(localStorage.getItem("memap_trackers") || "[]").length);

const openReset = async (p) => {
  await p.getByRole("button", { name: /^You$/ }).first().click(); await p.waitForTimeout(1200);
  await p.getByRole("button", { name: /^Settings/ }).first().click(); await p.waitForTimeout(1200);
  await p.getByText(/^Data & Privacy|^Data and privacy|^Your data/i).first().click().catch(async () => {
    await p.locator("button", { hasText: /Data/ }).first().click();
  });
  await p.waitForTimeout(900);
  await p.getByText("Reset All Data").first().click(); await p.waitForTimeout(900);
};
const dialogText = (p) => p.locator("[role=alertdialog]").innerText().catch(() => "");
const restoredLine = (p) => p.locator("[data-sync-restored]").innerText().catch(() => "");

// ---------- 1. test data on the phone → "Delete everything, iCloud too" ----------
{
  cloud = { data: null, tag: null, n: 0 };
  const { ctx, page: p } = await device("H");
  await p.goto(URL); await p.waitForTimeout(1500);
  const n = await seed(p);
  check("1: her days are in iCloud first", cloudEntries() === n, `${cloudEntries()} of ${n}`);
  await putTestData(p);
  await p.reload(); await p.waitForTimeout(2500);
  const before = cloud.data;
  await openReset(p);
  const txt = await dialogText(p);
  await p.screenshot({ path: `${OUT}/1-test-data-dialog.png` });
  check("1: the dialog says test data is here and her days are safe", /Test data is on this phone/.test(txt) && /safe in your iCloud/.test(txt), txt.replace(/\s+/g, " "));
  check("1: two plain choices", /Back to my days/.test(txt) && /Delete everything, iCloud too/.test(txt));
  check("1: nothing sent while the dialog is open", cloud.data === before);
  await p.locator("[data-reset-all]").click();
  await p.waitForTimeout(4500);
  const line = await restoredLine(p);
  check("1: no \"your days are here\" line after deleting everything", !line, line);
  check("1: the phone is empty and stays empty", (await entriesHere(p)) === 0 && (await trackersHere(p)) === 0, `${await entriesHere(p)} answers, ${await trackersHere(p)} questions`);
  check("1: iCloud is cleared too", cloudEntries() === 0 && !!doc()?.resetAt, `${cloudEntries()} answers in iCloud`);
  await p.reload(); await p.waitForTimeout(3000);
  check("1: still empty after another start", (await entriesHere(p)) === 0 && !(await restoredLine(p)));
  await p.screenshot({ path: `${OUT}/1-after-delete.png` });
  await ctx.close();
}

// ---------- 2. test data on the phone → "Back to my days" ----------
{
  cloud = { data: null, tag: null, n: 0 };
  const { ctx, page: p } = await device("K");
  await p.goto(URL); await p.waitForTimeout(1500);
  const n = await seed(p);
  await putTestData(p);
  await p.reload(); await p.waitForTimeout(2500);
  const before = cloud.data;
  await openReset(p);
  await p.locator("[data-reset-keep-cloud]").click();
  await p.waitForTimeout(4500);
  const line = await restoredLine(p);
  await p.screenshot({ path: `${OUT}/2-back-to-my-days.png` });
  check("2: her own days are back, not the test data", (await entriesHere(p)) === n && !(await p.evaluate(() => localStorage.getItem("memap_entries"))).includes("test-"), `${await entriesHere(p)} of ${n}`);
  check("2: the calm line says they came from iCloud", /Your days are here/.test(line), line);
  check("2: iCloud untouched", cloud.data === before);
  await ctx.close();
}

// ---------- 3. a phone without test data: one red button, everything gone at once ----------
{
  cloud = { data: null, tag: null, n: 0 };
  const { ctx, page: p } = await device("L");
  await p.goto(URL); await p.waitForTimeout(1500);
  await seed(p);
  await p.reload(); await p.waitForTimeout(2500);
  await openReset(p);
  const txt = await dialogText(p);
  await p.screenshot({ path: `${OUT}/3-plain-dialog.png` });
  check("3: the usual dialog, iCloud named", /in your iCloud, on all your devices/.test(txt) && /Reset Everything/.test(txt) && !/Back to my days/.test(txt), txt.replace(/\s+/g, " "));
  await p.locator("[data-reset-all]").click();
  await p.waitForTimeout(4500);
  check("3: empty here, no line, iCloud cleared — on the first tap", (await entriesHere(p)) === 0 && !(await restoredLine(p)) && cloudEntries() === 0 && !!doc()?.resetAt,
    `${await entriesHere(p)} here, ${cloudEntries()} in iCloud`);
  await ctx.close();
}

console.log(errors.length ? `page errors:\n${errors.join("\n")}` : "no page errors");
check("no page errors", errors.length === 0);
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
await b.close();
process.exit(failed.length ? 1 : 0);
