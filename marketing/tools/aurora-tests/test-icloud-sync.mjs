// iCloud sync (Dec 2 2026): the merge, end to end, in headless Chrome with a fake iCloud shared by several browser
// "devices" (each its own localStorage). The fake keeps a change tag like CloudKit: a save over a copy someone else
// replaced in between is refused, and the device must load, merge and save again.
// Run from marketing/tools with the worktree's dev server up:  PORT=8087 node aurora-tests/test-icloud-sync.mjs
import { chromium } from "playwright-core";

const PORT = process.env.PORT || "8087";
const URL = `http://localhost:${PORT}/`;
const b = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });

// ---------- the fake iCloud: one copy, a tag, an on/off switch ----------
const cloud = { data: null, tag: null, n: 0, offline: false, inject: null, conflicts: 0, saves: [], delayGet: 0 };
const doc = () => (cloud.data ? JSON.parse(cloud.data) : null);
const docItems = (key) => (doc()?.keys?.[key]?.i ?? []);
const docDead = (key) => (doc()?.keys?.[key]?.d ?? []);

const results = [];
const check = (name, ok, info = "") => { results.push({ name, ok: !!ok, info }); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${info ? "  — " + info : ""}`); };
const errors = [];

const device = async (name, opts = {}) => {
  const dev = { name, state: opts.state ?? "available", account: opts.account ?? "acct-1" };
  dev.ctx = await b.newContext({ viewport: { width: 390, height: 800 } });
  await dev.ctx.route(/^https?:\/\/(?!localhost)/, (r) => r.abort());
  await dev.ctx.exposeBinding("__cloudStatus", () => ({ state: dev.state, account: dev.account }));
  await dev.ctx.exposeBinding("__cloudGet", async () => {
    if (cloud.delayGet) await new Promise((r) => setTimeout(r, cloud.delayGet)); // a slow network
    if (cloud.offline) throw new Error("network");
    return cloud.data ? { data: cloud.data, tag: cloud.tag } : null;
  });
  await dev.ctx.exposeBinding("__cloudPut", (_src, data, tag) => {
    if (cloud.offline) throw new Error("network");
    if (cloud.inject) { const f = cloud.inject; cloud.inject = null; f(); } // another device saves right now
    if ((cloud.tag ?? null) !== (tag ?? null)) { cloud.conflicts++; return { ok: false }; }
    cloud.data = data; cloud.tag = `t${++cloud.n}`; cloud.saves.push(name);
    return { ok: true, tag: cloud.tag };
  });
  await dev.ctx.addInitScript(() => {
    window.__memapFakeCloud = { status: () => window.__cloudStatus(), get: () => window.__cloudGet(), put: (d, t) => window.__cloudPut(d, t) };
  });
  dev.page = await dev.ctx.newPage();
  dev.page.on("pageerror", (e) => errors.push(`${name}: ${e.message}`));
  return dev;
};
const open = async (dev) => { await dev.page.goto(URL); await dev.page.waitForTimeout(2500); };
const sync = (dev) => dev.page.evaluate(async () => {
  const m = await import("/src/lib/sync/index.ts");
  await m.syncNow(); await m.syncNow();
  return m.getSyncStatus().status;
});
const state = (dev) => dev.page.evaluate(() => {
  const j = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || d); } catch { return null; } };
  return {
    trackers: (j("memap_trackers", "[]") || []).map((t) => t.id).sort(),
    entries: (j("memap_entries", "[]") || []).map((e) => `${e.trackerId}|${e.date}=${e.value}`).sort(),
    notes: (j("memap_notes", "[]") || []).map((n) => `${n.id}:${n.text}`).sort(),
    language: localStorage.getItem("memap_language"),
    tourSeen: localStorage.getItem("memap_tour_seen"),
    ideasDismissed: localStorage.getItem("memap_ideas_dismissed"),
    tipsSeen: localStorage.getItem("memap_tips_seen"),
    pathStart: localStorage.getItem("memap_path_start"),
    remind: localStorage.getItem("memap_notification_time"),
  };
});
const iso = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const answer = (dev, trackerId, date, value) => dev.page.evaluate(([trackerId, date, value]) => {
  const all = JSON.parse(localStorage.getItem("memap_entries") || "[]").filter((e) => !(e.trackerId === trackerId && e.date === date));
  all.push({ id: `e-${trackerId}-${date}-${Math.random().toString(36).slice(2, 6)}`, trackerId, date, value });
  localStorage.setItem("memap_entries", JSON.stringify(all));
}, [trackerId, date, value]);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const tick = (ms = 25) => new Promise((r) => setTimeout(r, ms));

// ---------- 1. phone A, a person with days ----------
const A = await device("A");
await open(A);
const ids = await A.page.evaluate(async ([d1, d2, d3]) => {
  const dz = await import("/src/lib/doors.ts");
  const ids = await dz.ensureTemplates(["felt-stressed", "slept-enough"]);
  const E = [];
  for (const d of [d1, d2, d3]) for (const id of ids) E.push({ id: `e-${id}-${d}`, trackerId: id, date: d, value: d === d2 });
  localStorage.setItem("memap_entries", JSON.stringify(E));
  const notes = await import("/src/lib/notes.ts");
  await notes.addNote({ date: d1, text: "first note" });
  await notes.addNote({ date: d2, text: "second note" });
  localStorage.setItem("memap_language", "ru"); localStorage.setItem("memap_language_chosen", "true");
  localStorage.setItem("memap_tour_seen", "true"); localStorage.setItem("memap_ui", "new");
  localStorage.setItem("memap_path_start", d3);
  localStorage.setItem("memap_ideas_dismissed", "true"); // this phone's card dismissal: stays here
  localStorage.setItem("memap_tips_seen", JSON.stringify(["x"])); // a tour marker: only for restoring an empty phone
  return ids;
}, [iso(3), iso(2), iso(1)]);
const [T1, T2] = ids;
check("A syncs", (await sync(A)) === "on");
check("the cloud has A's questions, answers, notes", docItems("memap_trackers").length === 2 && docItems("memap_entries").length === 6 && docItems("memap_notes").length === 2,
  `${docItems("memap_trackers").length} q, ${docItems("memap_entries").length} a, ${docItems("memap_notes").length} n`);
check("device-only keys are not in the cloud's data", !doc().keys.memap_ideas_dismissed && !doc().keys.memap_tips_seen && !doc().keys.memap_sync_ledger);
const sA = await state(A);

// ---------- 2. phone B, new and empty: restored before the first screen ----------
const B = await device("B");
await open(B);
const sB = await state(B);
check("new phone B: questions, answers, notes are back", same(sA.trackers, sB.trackers) && same(sA.entries, sB.entries) && same(sA.notes, sB.notes),
  `${sB.trackers.length} q, ${sB.entries.length} a, ${sB.notes.length} n`);
check("new phone B: language, onboarding done, start day back", sB.language === "ru" && sB.tourSeen === "true" && !!sB.pathStart && sB.pathStart === sA.pathStart, JSON.stringify([sB.language, sB.tourSeen, sB.pathStart]));
check("new phone B: A's card dismissal did not travel", sB.ideasDismissed === null);
check("new phone B: tours already seen are not shown again", sB.tipsSeen === JSON.stringify(["x"]));
const line = await B.page.locator("[data-sync-restored]").innerText().catch(() => "");
check("new phone B: one calm line", /Твои дни здесь/.test(line), line);
check("new phone B: no onboarding", !(await B.page.locator("text=/Начать|Get started/").count()));
await B.page.screenshot({ path: "./aurora-tests/work/icloud-restored-b.png" });

// ---------- 3. edits on both ----------
await answer(A, T1, iso(0), true);
await A.page.evaluate(async () => { const n = await import("/src/lib/notes.ts"); await n.addNote({ date: new Date().toISOString().slice(0, 10), text: "from A" }); });
await tick();
await answer(B, T2, iso(0), false);
await B.page.evaluate(async () => {
  const n = await import("/src/lib/notes.ts");
  const first = (await n.getNotes()).find((x) => x.text === "first note");
  await n.updateNote(first.id, { text: "first note, edited on B" });
});
await sync(A); await sync(B); await sync(A);
let a = await state(A), bb = await state(B);
check("edits on both meet on both", same(a.entries, bb.entries) && same(a.notes, bb.notes) && a.entries.includes(`${T1}|${iso(0)}=true`) && a.entries.includes(`${T2}|${iso(0)}=false`)
  && a.notes.some((x) => x.endsWith("first note, edited on B")) && bb.notes.some((x) => x.endsWith("from A")), `${a.entries.length} answers, ${a.notes.length} notes`);

// ---------- 4. a delete stays deleted ----------
await A.page.evaluate(async (d) => {
  const n = await import("/src/lib/notes.ts");
  const second = (await n.getNotes()).find((x) => x.text === "second note");
  await n.deleteNote(second.id);
  localStorage.setItem("memap_entries", JSON.stringify(JSON.parse(localStorage.getItem("memap_entries")).filter((e) => e.date !== d)));
}, iso(3));
await sync(A); await sync(B); await sync(B); await sync(A);
a = await state(A); bb = await state(B);
check("deleted note and answers are gone on B and stay gone", !bb.notes.some((x) => x.endsWith(":second note")) && !bb.entries.some((x) => x.includes(`|${iso(3)}=`)) && same(a.entries, bb.entries) && same(a.notes, bb.notes),
  `${bb.notes.length} notes, ${bb.entries.length} answers`);
check("the cloud remembers the deletions", docDead("memap_notes").length === 1 && docDead("memap_entries").length === 2);

// ---------- 5. the same question on the same day, changed on both while offline: the newer wins ----------
cloud.offline = true;
await answer(A, T1, iso(1), true); await A.page.evaluate(() => localStorage.setItem("memap_notification_time", "20:00"));
await tick(40);
await answer(B, T1, iso(1), false); await B.page.evaluate(() => localStorage.setItem("memap_notification_time", "21:30"));
await sync(A); await sync(B); // offline: nothing goes anywhere, nothing breaks
cloud.offline = false;
await sync(A); await sync(B); await sync(A);
a = await state(A); bb = await state(B);
check("same day on both: the newer answer (B's) wins everywhere", a.entries.includes(`${T1}|${iso(1)}=false`) && same(a.entries, bb.entries));
check("one answer per question per day", a.entries.filter((x) => x.startsWith(`${T1}|${iso(1)}=`)).length === 1);
check("a setting changed on both: the newer (B's) wins", a.remind === "21:30" && bb.remind === "21:30", JSON.stringify([a.remind, bb.remind]));

// ---------- 6. two saves at the same moment: the later one merges instead of overwriting ----------
cloud.inject = () => {
  const d = JSON.parse(cloud.data);
  d.keys.memap_entries.i.push([`${T2}|${iso(5)}`, Date.now(), JSON.stringify({ id: "e-other", trackerId: T2, date: iso(5), value: true })]);
  cloud.data = JSON.stringify(d); cloud.tag = `t${++cloud.n}`;
};
const conflictsBefore = cloud.conflicts;
await answer(A, T2, iso(6), true);
await sync(A);
check("a save that lost the race loads, merges and saves again", cloud.conflicts > conflictsBefore && docItems("memap_entries").some(([id]) => id === `${T2}|${iso(5)}`) && docItems("memap_entries").some(([id]) => id === `${T2}|${iso(6)}`));
await sync(B);
bb = await state(B);
check("…and both answers reach B", bb.entries.includes(`${T2}|${iso(5)}=true`) && bb.entries.includes(`${T2}|${iso(6)}=true`));

// ---------- 7. a third, new phone gets the final state ----------
const C = await device("C");
await open(C);
const sC = await state(C); a = await state(A);
check("new phone C: everything as on A, deletions respected", same(sC.entries, a.entries) && same(sC.notes, a.notes) && same(sC.trackers, a.trackers), `${sC.entries.length} answers`);
await C.ctx.close();

// ---------- 8. the cloud copy is gone: A's days stay and go up again ----------
cloud.data = null; cloud.tag = null;
const before8 = await state(A);
await sync(A);
const after8 = await state(A);
check("an empty cloud deletes nothing here", same(before8, after8));
check("…and gets A's days again", docItems("memap_entries").length === after8.entries.length);

// ---------- 9. a list suddenly empty here (a bug, a cleared store) is held, then restored ----------
await A.page.evaluate(() => localStorage.setItem("memap_entries", "[]"));
await sync(A);
a = await state(A);
check("all answers vanished on A at once: they come back from iCloud", a.entries.length === after8.entries.length, `${a.entries.length}`);

// ---------- 10. iCloud off on a phone: the app works as before, Settings says so ----------
const D = await device("D", { state: "noAccount" });
await open(D);
const savesBefore = cloud.saves.length;
await D.page.evaluate(() => { localStorage.setItem("memap_tour_seen", "true"); localStorage.setItem("memap_entries", JSON.stringify([{ id: "d1", trackerId: "x", date: "2026-12-01", value: true }])); });
const dStatus = await sync(D);
check("iCloud off: status off, nothing sent, own data kept", dStatus === "off" && cloud.saves.length === savesBefore && (await state(D)).entries.length === 1);
const dLine = await D.page.evaluate(async () => { const i = (await import("/src/lib/i18n.ts")).default; return i.t("settings.dataICloudOff", { lng: "en" }); });
check("iCloud off: the quiet Settings line exists", dLine === "On this phone only: iCloud is off", dLine);
await D.ctx.close();

// ---------- 11. a cloud copy from a newer MeMap is never overwritten ----------
const saved = cloud.data;
cloud.data = JSON.stringify({ ...JSON.parse(saved), v: 2 }); cloud.tag = `t${++cloud.n}`;
const keep = await state(A);
const st11 = await sync(A);
check("newer cloud format: left alone, A's days untouched", st11 === "error" && JSON.parse(cloud.data).v === 2 && same(keep, await state(A)));
cloud.data = saved; cloud.tag = `t${++cloud.n}`;

// ---------- 12. test data on a phone (owner tools) never reaches iCloud ----------
const savesBefore12 = cloud.saves.length;
const docBefore12 = cloud.data;
await B.page.evaluate(async () => {
  const m = await import("/src/lib/sync/index.ts");
  m.pauseSyncForTestData();
  localStorage.setItem("memap_entries", "[]");
  localStorage.setItem("memap_notes", "[]");
});
await sync(B); await tick(3500);
check("paused for test data: nothing sent", cloud.saves.length === savesBefore12 && cloud.data === docBefore12);
await B.page.evaluate(async () => { const m = await import("/src/lib/sync/index.ts"); m.resetEverywhere({ testDataOnly: true }); }); // "Back to my days"
await B.page.reload(); await B.page.waitForTimeout(2500);
check("\"Back to my days\" on a test-data phone: the cloud is untouched", cloud.data === docBefore12);
bb = await state(B); a = await state(A);
check("…and B's real days come back from iCloud", same(bb.entries, a.entries) && same(bb.notes, a.notes), `${bb.entries.length} answers`);

// ---------- 13. Reset all data: gone here, in iCloud and on the other phone ----------
await A.page.evaluate(async () => { const m = await import("/src/lib/sync/index.ts"); m.resetEverywhere(); });
await A.page.reload(); await A.page.waitForTimeout(2500);
await sync(A);
a = await state(A);
check("reset: A starts empty and is not refilled", a.entries.length === 0 && a.notes.length === 0 && a.trackers.length === 0);
check("reset: the cloud copy is empty", docItems("memap_entries").length === 0 && docItems("memap_trackers").length === 0 && !!doc().resetAt);
await sync(B);
bb = await state(B);
check("reset: B's older days are cleared too", bb.entries.length === 0 && bb.trackers.length === 0, `${bb.entries.length} answers`);
await answer(B, "new-q", iso(0), true);
await sync(B); await sync(A);
// A was empty after its reset, so B's day arriving is a restore: the screens start again on it
await A.page.waitForTimeout(2500);
check("after a reset, new days sync again", (await state(A)).entries.length === 1);

// ---------- 14. a save goes up by itself a few seconds later ----------
const before14 = cloud.saves.length;
await answer(B, "new-q", iso(1), false);
const t14 = Date.now();
while (Date.now() - t14 < 10000 && !docItems("memap_entries").some(([id]) => id === `new-q|${iso(1)}`)) await tick(200);
const took = Date.now() - t14;
check("a save is sent by itself within a few seconds", cloud.saves.length > before14 && took < 8000, `${(took / 1000).toFixed(1)} s, saves by ${cloud.saves.slice(before14).join(",")}`);

// ---------- 15. today's testers: two phones that both had days BEFORE this update (a new iCloud, A and B gone) ----------
await A.ctx.close(); await B.ctx.close();
cloud.data = null; cloud.tag = null;
const legacy = async (name, days, flip) => {
  const dev = await device(name);
  await dev.ctx.addInitScript(([days, flip]) => {
    if (localStorage.getItem("seeded")) return;
    localStorage.setItem("seeded", "1");
    localStorage.setItem("memap_tour_seen", "true"); localStorage.setItem("memap_ui", "new");
    localStorage.setItem("memap_trackers", JSON.stringify([{ id: "q1", title: "Slept enough?", category: "Body", questionText: "Slept enough?", answerType: "boolean", periodDays: 14, threshold: 4, problemWhen: "no", adviceAboveThreshold: "", createdAt: "2026-10-01T10:00:00.000Z" }]));
    localStorage.setItem("memap_entries", JSON.stringify(days.map((d) => ({ id: `${d}`, trackerId: "q1", date: d, value: d === flip }))));
  }, [days, flip]);
  await open(dev);
  return dev;
};
const E = await legacy("E", ["2026-11-01", "2026-11-02", "2026-11-03"], "2026-11-02");
const F = await legacy("F", ["2026-11-02", "2026-11-03", "2026-11-04"], "2026-11-04");
await sync(E); await sync(F); await sync(E);
const sE = await state(E), sF = await state(F);
check("two phones with days from before: nothing lost, both the same", same(sE.entries, sF.entries) && sE.entries.length === 4, sE.entries.join(" "));
await E.ctx.close(); await F.ctx.close();

// ---------- 16. Reset all data while a sync is already on its way (Dec 3: her first reset brought days back) ----------
// The round has loaded nothing yet when Reset is tapped; its answer arrives after the phone was emptied.
// (a plain phone: E and F re-seed themselves on every load)
const G = await device("G");
await open(G);
await answer(G, "g1", iso(0), true); await answer(G, "g1", iso(1), false);
await sync(G);
check("phone G's days are in iCloud before the reset", docItems("memap_entries").length >= 2 && (await state(G)).entries.length >= 2);
const E16 = G;
cloud.delayGet = 1500;
await E16.page.evaluate(async () => {
  const m = await import("/src/lib/sync/index.ts");
  void m.syncNow();
  await new Promise((r) => setTimeout(r, 200));
  m.resetEverywhere();
});
await E16.page.waitForTimeout(3000); // the restart is late: the old round finishes first (it may restart the page itself)
cloud.delayGet = 0;
const e16 = await state(E16);
const mark16 = await E16.page.evaluate(() => !!localStorage.getItem("memap_sync_reset"));
check("a sync on its way when Reset is tapped puts nothing back", e16.entries.length === 0 && e16.trackers.length === 0 && mark16, `${e16.entries.length} answers, reset mark ${mark16}`);
await E16.page.reload(); await E16.page.waitForTimeout(2500); await sync(E16);
const e16b = await state(E16);
check("…and after the restart: empty here and in iCloud", e16b.entries.length === 0 && docItems("memap_entries").length === 0 && !!doc().resetAt, `${e16b.entries.length} answers here, ${docItems("memap_entries").length} in iCloud`);
await E16.ctx.close();

console.log(errors.length ? `page errors:\n${errors.join("\n")}` : "no page errors");
check("no page errors", errors.length === 0);
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
await b.close();
process.exit(failed.length ? 1 : 0);
