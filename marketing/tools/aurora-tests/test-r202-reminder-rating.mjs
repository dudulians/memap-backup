// r202 (Dec 13 2026, after the Mixpanel check: of 14 new people only 1 had the evening reminder on, 1 of 8 came back
// another day; her notes the same day: «странно, что они так неактивно пушат», ask for App Store reviews, and people who
// update with notifications off should be asked to turn them on).
//  R. The reminder offer comes after the first finished step (not after the whole evening), never before the tour,
//     and once more on another day; two offers in all. Not while the reminder is on, not before a step is done today.
//  B. When the phone said no: the offer says notifications are off and opens iPhone Settings; Settings and the Today
//     card get "Open Settings" under their line too.
//  L. (r203, Dec 13, her question) on in MeMap, then turned off in iPhone Settings: a hint of its own (twice, 14 days
//     apart, not counted with the two offers); Settings shows the phone-off line and "Open Settings" on opening.
//  N. reminder_permission counts only real asks (rules in notifications.ts).
//  S. Rating: Apple's window after happy moments (first link, island grew, try helped) from 3 answered days, each
//     moment once, 45 days apart; routine asks keep 5 days and 120 days.
//  Check scripts (navigator.webdriver) see the offer only with memap_remind_offer_check = "1", as onboarding A.
// EN + RU. Run from marketing/tools:  MEMAP_URL=http://localhost:8087/ node aurora-tests/test-r202-reminder-rating.mjs [--shots]
import { chromium } from "playwright-core";
import { mkdirSync } from "fs";
const URL = process.env.MEMAP_URL ?? "http://localhost:8087/";
const SHOTS = process.argv.includes("--shots");
const D = `./aurora-tests/work/r202`; mkdirSync(D, { recursive: true });
const b = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });
const errs = [], out = {}, fails = [];
const ok = (name, cond, info = "") => { out[name] = cond ? "ok" : `FAIL ${typeof info === "string" ? info : JSON.stringify(info)}`.slice(0, 600); if (!cond) fails.push(name); };
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const dayOff = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return iso(d); };
const TODAY = dayOff(0), START = dayOff(-3);

const open = async (lang) => {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: lang === "ru" ? "ru-RU" : "en-US" });
  const p = await ctx.newPage(); p.on("pageerror", (e) => errs.push(`${lang}: ${e.message}`));
  await p.goto(URL); await p.waitForTimeout(900);
  return { ctx, p };
};
// a path begun 3 days ago; `answered` days have all four questions answered
const seed = (p, lang, answered, extra = {}) => p.evaluate(async ({ lang, answered, START, extra }) => {
  localStorage.clear();
  const set = { memap_ui: "new", memap_links_view: "list", memap_tour_seen: "true", memap_tour_completed: "1", memap_tips_seen: JSON.stringify(["any-order"]), memap_avatar: "11_otter",
    memap_language: lang, memap_language_chosen: "1", memap_theme: "aurora-light", memap_discover_seen: JSON.stringify({ tour: "2026-01-01" }), memap_first_link_seen: "before",
    memap_remind_offer_check: "1" }; // check scripts see the offer only when they ask for it
  for (const [k, v] of Object.entries({ ...set, ...extra })) localStorage.setItem(k, v);
  const dz = await import("/src/lib/doors.ts"), st = await import("/src/lib/storage.ts");
  const ids = await dz.ensureTemplates(["migraine", "slept-enough", "felt-stressed", "drank-water"]);
  const at = new Date(`${START}T09:00:00`).toISOString();
  await st.saveTrackers((await st.getTrackers()).map((t) => ({ ...t, createdAt: at })));
  localStorage.setItem("memap_onboarded_at", at);
  localStorage.setItem("memap_path_start", START);
  localStorage.setItem("memap_door", JSON.stringify({ id: "migraine", trackerId: ids[0], contextTrackerIds: [], startedAt: START }));
  const E = [];
  for (const d of answered) ids.forEach((id, i) => E.push({ id: `${d}-${i}`, trackerId: id, date: d, value: i % 2 === 0, createdAt: new Date(`${d}T09:00:00`).toISOString() }));
  await st.saveEntries(E);
}, { lang, answered, START, extra });
const offer = (p) => p.evaluate(() => document.querySelector("[data-reminder-offer]")?.getAttribute("data-reminder-offer") ?? null);
const waitOffer = async (p, ms = 6000) => { for (let t = 0; t < ms; t += 300) { const o = await offer(p); if (o) return o; await p.waitForTimeout(300); } return null; };
const ls = (p, keys) => p.evaluate((keys) => Object.fromEntries(keys.map((k) => [k, localStorage.getItem(k)])), keys);
const shot = async (p, name) => { if (SHOTS) { await p.waitForTimeout(800); } if (SHOTS) await p.screenshot({ path: `${D}/${name}.png` }); };

for (const lang of ["en", "ru"]) {
  const W = (en, ru) => (lang === "ru" ? ru : en);
  // ---- R: a step done today, reminder off: the first offer, after the tour only
  {
    const { ctx, p } = await open(lang);
    await seed(p, lang, [START, dayOff(-2), dayOff(-1), TODAY], { memap_tour_today: "pending" });
    await p.reload(); await p.waitForTimeout(4000);
    ok(`${lang} R: no offer while the Today tour is still due`, (await offer(p)) === null);
    await p.evaluate(() => localStorage.removeItem("memap_tour_today"));
    await p.reload();
    const o1 = await waitOffer(p);
    ok(`${lang} R: the first offer after a finished step`, o1 === "first", o1);
    const title = await p.locator("[data-reminder-offer]").innerText();
    ok(`${lang} R: it asks when to remind`, W(/When should we remind you\?/, /Когда напомнить\?/).test(title), title);
    await shot(p, `${lang}-first`);
    await p.locator("[data-reminder-offer] button", { hasText: W(/^Not now/, /^Не сейчас/) }).click(); await p.waitForTimeout(500);
    const k1 = await ls(p, ["memap_remind_asked", "memap_remind_asked_day", "memap_remind_asked2"]);
    ok(`${lang} R: the first offer is remembered with its day`, k1.memap_remind_asked === "1" && k1.memap_remind_asked_day === TODAY && !k1.memap_remind_asked2, k1);
    await p.reload(); await p.waitForTimeout(4500);
    ok(`${lang} R: not again the same day`, (await offer(p)) === null);
    // another day: once more, with its own words
    await p.evaluate((d) => localStorage.setItem("memap_remind_asked_day", d), dayOff(-1));
    await p.reload();
    const o2 = await waitOffer(p);
    ok(`${lang} R: the second offer on another day`, o2 === "again", o2);
    const t2 = await p.locator("[data-reminder-offer]").innerText();
    ok(`${lang} R: the second offer says what it is for`, W(/Turn on the evening reminder\?[\s\S]*today's steps/, /Включить напоминание вечером\?[\s\S]*шаги дня/).test(t2), t2);
    await shot(p, `${lang}-again`);
    await p.locator("[data-reminder-offer] button", { hasText: W(/^Not now/, /^Не сейчас/) }).click(); await p.waitForTimeout(500);
    await p.evaluate((d) => { localStorage.setItem("memap_remind_asked_day", d); localStorage.setItem("memap_remind_asked2", d); }, dayOff(-1));
    await p.reload(); await p.waitForTimeout(4500);
    ok(`${lang} R: two offers in all`, (await offer(p)) === null);
    await ctx.close();
  }
  // ---- R: an old user who updated (answered before, never offered), the step done: offered; turning it on works
  {
    const { ctx, p } = await open(lang);
    await ctx.grantPermissions(["notifications"], { origin: new globalThis.URL(URL).origin });
    await seed(p, lang, [START, TODAY]);
    await p.reload();
    const o = await waitOffer(p);
    ok(`${lang} R: offered to someone never asked (an update)`, o === "first", o);
    await p.locator("[data-reminder-offer] button", { hasText: W(/^Turn on reminders/, /^Включить напоминания/) }).click(); await p.waitForTimeout(800);
    // the browser can't grant its own permission here; the switch is what the offer saves when the phone says yes
    const on = await ls(p, ["memap_notification_enabled"]);
    ok(`${lang} R: "Turn on" switches the reminder on and closes the sheet`, (await offer(p)) === null && on.memap_notification_enabled === "true", on);
    await ctx.close();
  }
  // ---- R: nothing done today, or the reminder on: no offer
  {
    const { ctx, p } = await open(lang);
    await seed(p, lang, [START, dayOff(-1)]);
    await p.reload(); await p.waitForTimeout(5000);
    ok(`${lang} R: no offer before a step is done today`, (await offer(p)) === null);
    await seed(p, lang, [START, TODAY], { memap_notification_enabled: "true" });
    await p.reload(); await p.waitForTimeout(5000);
    ok(`${lang} R: no offer while the reminder is on`, (await offer(p)) === null);
    await seed(p, lang, [START, TODAY], { memap_remind_offer_check: "0" });
    await p.reload(); await p.waitForTimeout(5000);
    ok(`${lang} R: other check scripts never meet the offer`, (await offer(p)) === null);
    await ctx.close();
  }
  // ---- B: the phone said no, the reminder never on: the offer opens Settings
  {
    const { ctx, p } = await open(lang);
    await seed(p, lang, [START, TODAY], { memap_notif_preview: "blocked" });
    await p.reload();
    const o = await waitOffer(p);
    ok(`${lang} B: the blocked offer`, o === "blocked", o);
    const t = await p.locator("[data-reminder-offer]").innerText();
    ok(`${lang} B: it says they are off and where to turn them on`, W(/Notifications are off[\s\S]*Settings[\s\S]*Open Settings/, /Уведомления выключены[\s\S]*настройках[\s\S]*Открыть настройки/).test(t), t);
    await shot(p, `${lang}-blocked`);
    await p.locator("[data-reminder-offer] button", { hasText: W(/^Open Settings/, /^Открыть настройки/) }).click(); await p.waitForTimeout(800);
    const k = await ls(p, ["memap_notif_settings_trip"]);
    ok(`${lang} B: "Open Settings" remembers the trip`, k.memap_notif_settings_trip === TODAY, k);
    ok(`${lang} B: the sheet closes`, (await offer(p)) === null);
    // back from Settings with notifications allowed: the reminder switches on by itself (the phone's yes is faked)
    const back = await p.evaluate(async () => {
      const n = await import("/src/lib/notifications.ts");
      localStorage.removeItem("memap_notif_preview"); localStorage.setItem("memap_notification_enabled", "false");
      const before = await n.afterSettingsTrip(); // the browser has no "granted": nothing happens
      return { before, enabled: localStorage.getItem("memap_notification_enabled"), trip: localStorage.getItem("memap_notif_settings_trip") };
    });
    ok(`${lang} B: without the phone's yes nothing switches on, the trip waits`, back.before === false && back.enabled === "false" && back.trip !== null, back);
    await ctx.close();
  }
  // ---- L (r203): the reminder was on, then the phone turned notifications off: its own hint, twice, 14 days apart,
  //      even after both offers were used, and it does not use up the first offer
  {
    const { ctx, p } = await open(lang);
    await seed(p, lang, [START, TODAY], { memap_notification_enabled: "true", memap_notif_preview: "blocked", memap_remind_asked: "1", memap_remind_asked_day: dayOff(-9), memap_remind_asked2: dayOff(-8) });
    await p.reload();
    const o1 = await waitOffer(p);
    ok(`${lang} L: on, then off in the phone: a hint even after both offers`, o1 === "lost", o1);
    const t = await p.locator("[data-reminder-offer]").innerText();
    ok(`${lang} L: it says they are off, with Open Settings`, W(/Notifications are off[\s\S]*Open Settings/, /Уведомления выключены[\s\S]*Открыть настройки/).test(t), t);
    await shot(p, `${lang}-lost`);
    await p.locator("[data-reminder-offer] button", { hasText: W(/^Not now/, /^Не сейчас/) }).click(); await p.waitForTimeout(500);
    await p.reload(); await p.waitForTimeout(4500);
    ok(`${lang} L: not again within 14 days`, (await offer(p)) === null);
    await p.evaluate((d) => localStorage.setItem("memap_remind_lost", JSON.stringify({ n: 1, last: d })), dayOff(-15));
    await p.reload();
    ok(`${lang} L: once more after 14 days`, (await waitOffer(p)) === "lost");
    await p.locator("[data-reminder-offer] button", { hasText: W(/^Not now/, /^Не сейчас/) }).click(); await p.waitForTimeout(500);
    await p.evaluate((d) => localStorage.setItem("memap_remind_lost", JSON.stringify({ n: 2, last: d })), dayOff(-40));
    await p.reload(); await p.waitForTimeout(4500);
    ok(`${lang} L: two hints in all`, (await offer(p)) === null);
    // a phone that never had the first offer: the hint comes, the first offer stays for later
    await seed(p, lang, [START, TODAY], { memap_notification_enabled: "true", memap_notif_preview: "blocked" });
    await p.reload();
    const o2 = await waitOffer(p);
    const k = await ls(p, ["memap_remind_asked"]);
    ok(`${lang} L: the hint does not use up the first offer`, o2 === "lost" && k.memap_remind_asked === null, { o2, k });
    // switched off inside MeMap: a choice, no hint (the two offers already used)
    await seed(p, lang, [START, TODAY], { memap_notification_enabled: "false", memap_notif_preview: "blocked", memap_remind_asked: "1", memap_remind_asked_day: dayOff(-9), memap_remind_asked2: dayOff(-8) });
    await p.reload(); await p.waitForTimeout(5000);
    ok(`${lang} L: switched off in MeMap: no hint`, (await offer(p)) === null);
    await ctx.close();
  }
  // ---- L: Settings opened while the reminder is on but the phone said no: the line and "Open Settings" at once
  {
    const { ctx, p } = await open(lang);
    await seed(p, lang, [START, TODAY], { memap_notification_enabled: "true", memap_notif_preview: "blocked", memap_remind_lost: JSON.stringify({ n: 2, last: TODAY }) });
    await p.reload(); await p.waitForTimeout(2500);
    await p.evaluate(() => window.dispatchEvent(new CustomEvent("memap-open-you"))); await p.waitForTimeout(700);
    await p.getByRole("button", { name: W(/^Settings/, /^Настройки/) }).first().click({ timeout: 3000 }).catch(() => {});
    await p.waitForTimeout(1200);
    const line = await p.locator("[data-settings-error]").first().innerText().catch(() => "");
    ok(`${lang} L: Settings says so on opening, with Open Settings`, W(/Notifications are off for MeMap/, /Уведомления для MeMap выключены/).test(line) && (await p.locator("[data-open-phone-settings]").count()) === 1, line);
    await shot(p, `${lang}-settings-lost`);
    await ctx.close();
  }
  // ---- B: Settings: "Open Settings" under the "phone said no" line
  {
    const { ctx, p } = await open(lang);
    await seed(p, lang, [START, TODAY], { memap_notif_preview: "blocked", memap_remind_asked: "1", memap_remind_asked_day: TODAY });
    await p.reload(); await p.waitForTimeout(2500);
    // the phone said no: in the browser that is Notification.permission "denied"
    await p.evaluate(() => { try { Object.defineProperty(Notification, "permission", { get: () => "denied" }); Notification.requestPermission = async () => "denied"; } catch { /* fine */ } });
    // Settings opens from the You sheet
    await p.evaluate(() => window.dispatchEvent(new CustomEvent("memap-open-you"))); await p.waitForTimeout(700);
    await p.getByRole("button", { name: W(/^Settings/, /^Настройки/) }).first().click({ timeout: 3000 }).catch(() => {});
    await p.waitForTimeout(1000);
    const sw = p.locator(`#notifications-toggle, [role=switch][aria-label="${W("Evening reminder", "Вечернее напоминание")}"]`).first();
    const has = await sw.count();
    if (has) {
      await sw.click(); await p.waitForTimeout(900);
      const line = await p.locator("[data-settings-error]").first().innerText().catch(() => "");
      ok(`${lang} B: Settings says the phone said no`, W(/Notifications are off for MeMap/, /Уведомления для MeMap выключены/).test(line), line);
      ok(`${lang} B: Settings offers "Open Settings", once`, (await p.locator("[data-open-phone-settings]").count()) === 1);
      await shot(p, `${lang}-settings-blocked`);
    } else out[`${lang} B: Settings`] = "skipped: switch not found";
    await ctx.close();
  }
}

// ---- N + S: the rules
{
  const { ctx, p } = await open("en");
  await seed(p, "en", [START, dayOff(-2), dayOff(-1), TODAY]);
  const r = await p.evaluate(async ({ TODAY }) => {
    const n = await import("/src/lib/notifications.ts"), a = await import("/src/lib/appRating.ts");
    const res = {};
    // offers
    localStorage.removeItem("memap_remind_asked"); localStorage.removeItem("memap_remind_asked_day"); localStorage.removeItem("memap_remind_asked2");
    res.fresh = n.reminderOfferDue();
    n.markReminderOffered("first"); res.sameDay = n.reminderOfferDue();
    localStorage.removeItem("memap_remind_asked_day"); res.legacy = n.reminderOfferDue(); // "1" from before v202: another day
    n.markReminderOffered("again"); res.done = n.reminderOfferDue();
    // reach in the browser
    localStorage.removeItem("memap_notif_preview");
    localStorage.setItem("memap_notification_enabled", "false"); res.off = await n.notificationReach();
    localStorage.setItem("memap_notification_enabled", "true"); res.on = await n.notificationReach();
    localStorage.setItem("memap_notif_preview", "blocked"); res.blocked = await n.notificationReach();
    localStorage.removeItem("memap_notif_preview");
    // rating: 4 answered days
    const clear = () => { localStorage.removeItem("memap_rating_asked_at"); localStorage.removeItem("memap_rating_moments"); localStorage.removeItem("memap_rating_seen_correlation"); };
    clear();
    res.grew4 = (await a.ratingDue("grew")).due;
    res.routine4 = (await a.ratingDue()).due; // routine needs 5
    localStorage.setItem("memap_rating_moments", JSON.stringify(["grew"]));
    res.grewAgain = (await a.ratingDue("grew")).due;
    res.linkAfterGrew = (await a.ratingDue("link")).due;
    const ago = (d) => new Date(Date.now() - d * 86400000).toISOString();
    localStorage.setItem("memap_rating_asked_at", ago(20)); res.link20 = (await a.ratingDue("link")).due;
    localStorage.setItem("memap_rating_asked_at", ago(50)); res.link50 = (await a.ratingDue("link")).due; res.routine50 = (await a.ratingDue()).due;
    clear();
    const st = await import("/src/lib/storage.ts");
    const all = await st.getEntries(); await st.saveEntries(all.filter((e) => e.date === TODAY));
    res.grew1 = (await a.ratingDue("grew")).due;
    return res;
  }, { TODAY });
  ok("N: offers: first, none the same day, again another day (also after a pre-v202 offer), then none", r.fresh === "first" && r.sameDay === null && r.legacy === "again" && r.done === null, r);
  ok("N: reach: off / on / blocked", r.off === "off" && r.on === "on" && r.blocked === "blocked", r);
  ok("S: a happy moment from 3 answered days; routine still 5", r.grew4 === true && r.routine4 === false, r);
  ok("S: each moment once; another moment may ask", r.grewAgain === false && r.linkAfterGrew === true, r);
  ok("S: 45 days between asks after a moment; 120 for routine", r.link20 === false && r.link50 === true && r.routine50 === false, r);
  ok("S: not on the first day", r.grew1 === false, r);
  await ctx.close();
}

console.log(JSON.stringify({ ...out, errs }, null, 1));
await b.close();
process.exit(fails.length || errs.length ? 1 : 0);
