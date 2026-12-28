import { Capacitor } from "@capacitor/core";
import { getUiMode } from "@/lib/uiMode";
import { LocalNotifications } from "@capacitor/local-notifications";
import { Tracker, TrackerEntry } from "@/types/tracker";
import { getTrackerEmoji } from "@/lib/categoryHelpers";
import i18n from "@/lib/i18n";
import { doneBy, keptExperiments, runningExperiments, EXPERIMENT_DAYS, fixDefaultReminders, periodTry, scopeOf, smartRemindTime, type Experiment } from "@/lib/experiments";
import { ideaOf, scopedIdeaOf, scopedStepOf, testNameOf, testTodayOf } from "@/lib/testWords";
import { getTrackers, getEntries, getTrackersNow } from "@/lib/storage";
import { calendarOnly, markedPeriod, periodDaysAhead } from "@/lib/periodMark";
import { getNotes } from "@/lib/notes";
import { progressLines } from "@/lib/reminderLines";
import { localizeTrackerTitle, localizeTrackerAdvice, localizeTrackerQuestion } from "@/lib/trackerLocalize";
import { track } from "@/lib/analytics";
import { isLit } from "@/lib/lighthouses";
import { HOME_HARM_IDS } from "@/lib/supportLines";
import { matchTemplateIdByTitle } from "@/lib/relatedQuestions";
import { A11yNative } from "@/lib/colorBlind";
import { plusState, REMIND_BEFORE } from "@/lib/plus";
import { formatDate } from "@/lib/dateFormat";

const NOTIFICATION_ENABLED_KEY = "memap_notification_enabled";
const NOTIFICATION_TIME_KEY = "memap_notification_time";
const THRESHOLD_ALERTS_KEY = "memap_threshold_alerts";
const NOTIFIED_CYCLES_KEY = "memap_notified_cycles";
// Legacy id used by the old single repeating notification. Kept around
// only so we can cancel it on first run of the new scheduler — once
// every install has migrated this can go.
const LEGACY_DAILY_NOTIFICATION_ID = 1;

// Window of days we pre-schedule. Each day gets its own non-repeating
// notification with a date-based id, so we can cancel any single day
// (e.g. to skip "today" once it's already filled).
//
// Bumped from 7 to 60 in 1.7.6 to survive users who stop opening the
// app for weeks. The queue is only refilled on cold start, so with a
// 7-day window a lapsed user would silently stop receiving reminders
// after a week — exactly the moment we most want to re-engage them.
// 60 days is a generous safety net; iOS caps at 64 scheduled
// notifications per app so we stay well under that.
const DAYS_AHEAD = 60;
/** a try's daily reminder (board 65): the same date id, shifted */
const TRY_ID_OFFSET = 1_000_000_000;

// Encode a date as a 32-bit-safe integer id: YYYYMMDD.
const dateToNotificationId = (date: Date): number =>
  date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate();

const localISODate = (date: Date): string => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

// Today is "filled" when every active (non-archived) tracker has an
// entry for today's date. If there are no active trackers, treat as
// filled (nothing to remind about).
/** the day whose questions were all answered before the evening (YYYY-MM-DD) */
const ANSWERED_EARLY_KEY = "memap_answered_early";

const isTodayFilled = async (): Promise<boolean> => {
  try {
    const [trackers, entries] = await Promise.all([getTrackers(), getEntries()]);
    const active = trackers.filter((t) => !t.archived);
    if (active.length === 0) return true;
    // the new screens: done when the path says so (a follow-up that wasn't needed counts as done;
    // Nov 8 2026: the reminder came on a finished evening)
    if (getUiMode() === "new") {
      const { pathModel } = await import("@/lib/pathSteps");
      return pathModel(trackers, entries).leftToday === 0;
    }
    const todayIso = localISODate(new Date());
    const answered = new Set(
      entries.filter((e) => e.date === todayIso).map((e) => e.trackerId),
    );
    return active.every((t) => answered.has(t.id));
  } catch {
    // best-effort — never block scheduling on storage errors
    return false;
  }
};

export interface NotificationSettings {
  enabled: boolean;
  time: string;
  thresholdAlerts: boolean;
}

export const getNotificationSettings = (): NotificationSettings => {
  const enabled = localStorage.getItem(NOTIFICATION_ENABLED_KEY) === "true";
  const time = localStorage.getItem(NOTIFICATION_TIME_KEY) || "20:00";
  // New screens: limit alerts are OFF unless she turns them on (her rule,
  // Nov 2026: no "time to act" pushes by default). Classic keeps its old default.
  const stored = localStorage.getItem(THRESHOLD_ALERTS_KEY);
  const thresholdAlerts = getUiMode() === "classic" ? stored !== "false" : stored === "true";
  return { enabled, time, thresholdAlerts };
};

export const saveNotificationSettings = (settings: NotificationSettings): void => {
  track("reminders_changed", { enabled: settings.enabled, hour: Number(settings.time.split(":")[0]) || 0 });
  localStorage.setItem(NOTIFICATION_ENABLED_KEY, settings.enabled.toString());
  localStorage.setItem(NOTIFICATION_TIME_KEY, settings.time);
  localStorage.setItem(THRESHOLD_ALERTS_KEY, settings.thresholdAlerts.toString());
};

export type PermissionFailure =
  | "insecure-origin"    // Served over HTTP on a non-localhost host — mobile browsers block Notification entirely.
  | "unsupported"        // Browser doesn't expose the Notification API at all (iOS Safari in a regular tab).
  | "denied"             // User actively denied the system prompt.
  | "unknown";

export interface PermissionResult {
  granted: boolean;
  reason?: PermissionFailure;
  /** the phone's own question was really put (not an answer it already had) */
  asked?: boolean;
}

/**
 * Detailed permission request. Distinguishes between "user said no" and
 * "the browser environment can't even ask" so the UI can show a useful
 * message (e.g. "open the installed app" instead of "permission denied").
 */
/** Asks for reminders and counts what the phone said (Nov 11 2026: a reminder switched on in the app does
 *  nothing when the phone said no, and that was invisible). Only yes/no and the reason, nothing else. */
export const requestNotificationPermissionDetailed = async (): Promise<PermissionResult> => {
  const r = await askNotificationPermission();
  // counted only when the phone really asked, or said no (Dec 13 2026: every re-schedule of an allowed reminder
  // sent one, 79 a week from one person, and the count meant nothing)
  if (r.asked || !r.granted) track("reminder_permission", { granted: r.granted, ...(r.granted ? {} : { reason: String(r.reason ?? "unknown") }) });
  return r;
};
const askNotificationPermission = async (): Promise<PermissionResult> => {
  try {
    if (Capacitor.getPlatform() === "web") {
      // Insecure origin: anything that isn't HTTPS or localhost. Mobile
      // Chrome / iOS Safari refuse to even load the Notification API here,
      // so the request silently returns "denied".
      const isSecure =
        typeof window !== "undefined" &&
        (window.isSecureContext ||
          window.location.hostname === "localhost" ||
          window.location.hostname === "127.0.0.1");
      if (!isSecure) return { granted: false, reason: "insecure-origin" };

      if (!("Notification" in window)) return { granted: false, reason: "unsupported" };

      if (Notification.permission === "granted") return { granted: true };
      const permission = await Notification.requestPermission();
      if (permission === "granted") return { granted: true, asked: true };
      return { granted: false, reason: "denied", asked: true };
    }

    const current = await LocalNotifications.checkPermissions();
    if (current.display === "granted") return { granted: true };

    const asked = current.display !== "denied";
    const requested = await LocalNotifications.requestPermissions();
    if (requested.display === "granted") return { granted: true, asked };
    return { granted: false, reason: "denied", asked };
  } catch (error) {
    console.error("Notification permission error", error);
    return { granted: false, reason: "unknown" };
  }
};

// Back-compat: boolean-only version still used by scheduleNotification etc.
export const requestNotificationPermission = async (): Promise<boolean> => {
  const r = await requestNotificationPermissionDetailed();
  return r.granted;
};

// ---- Can the evening reminder reach her? (Dec 13 2026) ----
// Mixpanel, Dec 5–12: of 14 new people only 1 had the reminder on, and 1 of 8 came back another day. The offer came
// once, only after the whole first evening; now it comes after the first finished step (still after the tour), and
// once more on another day. Her note the same day: people who update and had turned notifications off get the
// offer too, and when the phone itself said no, the card opens iPhone Settings.

/** "on" = switched on and allowed; "off" = off in MeMap, the phone would still ask; "blocked" = the phone said no,
 *  only iPhone Settings can turn them back on. */
export type NotificationReach = "on" | "off" | "blocked";
const PREVIEW_REACH_KEY = "memap_notif_preview"; // browser checks only: "blocked" / "granted" = what the phone would say
const phoneAllows = async (): Promise<"granted" | "denied" | "prompt"> => {
  // the browser preview has no phone: only the check scripts' key says what the phone would answer
  if (Capacitor.getPlatform() === "web") {
    const v = localStorage.getItem(PREVIEW_REACH_KEY);
    return v === "blocked" ? "denied" : v === "granted" ? "granted" : "prompt";
  }
  const p = await LocalNotifications.checkPermissions();
  return p.display === "granted" ? "granted" : p.display === "denied" ? "denied" : "prompt";
};
export const notificationReach = async (): Promise<NotificationReach> => {
  const on = getNotificationSettings().enabled;
  try {
    const p = await phoneAllows();
    if (p === "denied") return "blocked";
    // in the browser the switch is all there is (the checks never grant the browser's own permission)
    if (Capacitor.getPlatform() === "web") return on ? "on" : "off";
    return on && p === "granted" ? "on" : "off";
  } catch { return on ? "on" : "off"; }
};

const ASKED_KEY = "memap_remind_asked";        // "1": the first offer was made (since v80)
const ASKED_DAY_KEY = "memap_remind_asked_day"; // the day of the first offer (since v202)
const ASKED_AGAIN_KEY = "memap_remind_asked2";  // the day of the second, last offer
/** Which offer is due now: the first one, a second one on another day, or none (two is all). */
export const reminderOfferDue = (): "first" | "again" | null => {
  try {
    if (localStorage.getItem(ASKED_KEY) !== "1") return "first";
    if (localStorage.getItem(ASKED_AGAIN_KEY)) return null;
    return localStorage.getItem(ASKED_DAY_KEY) === localISODate(new Date()) ? null : "again";
  } catch { return null; }
};
export const markReminderOffered = (which: "first" | "again"): void => {
  try {
    if (which === "first") { localStorage.setItem(ASKED_KEY, "1"); localStorage.setItem(ASKED_DAY_KEY, localISODate(new Date())); }
    else localStorage.setItem(ASKED_AGAIN_KEY, localISODate(new Date()));
  } catch { /* asked again some day: harmless */ }
};

// Reminders were on in MeMap, then notifications were turned off in iPhone Settings (Dec 13 2026, her question: do we
// give a hint to someone who switched them off after having them?): a hint of its own, not counted with the two
// offers above, at most twice, 14 days apart. Switching the reminder off inside MeMap is a choice: no hint for that.
const LOST_KEY = "memap_remind_lost"; // {"n": hints shown, "last": "YYYY-MM-DD"}
const LOST_GAP_DAYS = 14;
export const lostReminderDue = (): boolean => {
  try {
    if (!getNotificationSettings().enabled) return false;
    const v = JSON.parse(localStorage.getItem(LOST_KEY) || "null") as { n: number; last: string } | null;
    if (!v) return true;
    if (v.n >= 2) return false;
    return Date.now() - new Date(`${v.last}T00:00:00`).getTime() >= LOST_GAP_DAYS * 86400000;
  } catch { return false; }
};
export const markLostOffered = (): void => {
  try {
    const v = JSON.parse(localStorage.getItem(LOST_KEY) || "null") as { n: number } | null;
    localStorage.setItem(LOST_KEY, JSON.stringify({ n: (v?.n ?? 0) + 1, last: localISODate(new Date()) }));
  } catch { /* shown again some day: harmless */ }
};

const SETTINGS_TRIP_KEY = "memap_notif_settings_trip";
/** Opens MeMap's page in iPhone Settings (Notifications is on it). Native: A11yPlugin.openSettings; an older build
 *  without it gets the plain app-settings: link. */
export const openPhoneSettings = async (from: string): Promise<void> => {
  track("notif_settings_opened", { from });
  try { localStorage.setItem(SETTINGS_TRIP_KEY, localISODate(new Date())); } catch { /* the reminder just won't switch on by itself */ }
  if (Capacitor.isNativePlatform()) {
    try { await A11yNative.openSettings(); return; } catch { /* below */ }
  }
  try { window.open("app-settings:", "_blank"); } catch { /* nothing more to do */ }
};
/** Back from iPhone Settings: if notifications are allowed now, the evening reminder switches on by itself. */
export const afterSettingsTrip = async (): Promise<boolean> => {
  let since: string | null = null;
  try { since = localStorage.getItem(SETTINGS_TRIP_KEY); } catch { return false; }
  if (!since) return false;
  // a trip from more than two days ago is over
  if (Date.now() - new Date(`${since}T00:00:00`).getTime() > 3 * 86400000) { try { localStorage.removeItem(SETTINGS_TRIP_KEY); } catch { /* fine */ } return false; }
  try { if ((await phoneAllows()) !== "granted") return false; } catch { return false; }
  try { localStorage.removeItem(SETTINGS_TRIP_KEY); } catch { /* fine */ }
  const next = { ...getNotificationSettings(), enabled: true };
  saveNotificationSettings(next);
  try { await scheduleNotification(next); } catch { /* next start */ }
  track("notif_back_on");
  window.dispatchEvent(new Event("memap-reminder-on"));
  return true;
};

// Cancel ALL daily notifications we may have scheduled. Iterates a
// window of date-based ids around today, plus the legacy single-id
// notification, so the keychain is left clean before re-scheduling.
export const cancelNotification = async (): Promise<void> => {
  if (Capacitor.getPlatform() === "web") return;
  try {
    const ids: { id: number }[] = [{ id: LEGACY_DAILY_NOTIFICATION_ID }];
    const today = new Date();
    // ±60 days is more than enough — covers anything we ever scheduled
    // ahead, plus any stragglers from past windows that didn't fire.
    for (let offset = -60; offset <= 60; offset++) {
      const d = new Date(today);
      d.setDate(today.getDate() + offset);
      ids.push({ id: dateToNotificationId(d) });
      ids.push({ id: dateToNotificationId(d) + TRY_ID_OFFSET });
    }
    await LocalNotifications.cancel({ notifications: ids });
    // every test reminder in any slot (Nov 8 2026: a test stopped on "No" kept its pushes in slots 2+)
    const pending = await LocalNotifications.getPending();
    const tries = pending.notifications.filter((n) => n.id >= TRY_ID_OFFSET).map((n) => ({ id: n.id }));
    if (tries.length > 0) await LocalNotifications.cancel({ notifications: tries });
  } catch (error) {
    console.error("Notification cancel error", error);
  }
};

// Re-builds the daily notification queue from scratch. Call this:
//   - on cold app start

/** What will be scheduled: one reminder a day for DAYS_AHEAD days (none today if
 *  today is done). Apart from scheduling so it can be checked anywhere. */
export const reminderPlan = async (
  settings: NotificationSettings,
): Promise<Push[]> => {
  const [hour, minute] = settings.time.split(":").map(Number);
  const now = new Date();
  const todayFilled = await isTodayFilled();
  // Answered before the evening (her note, Dec 6 2026: today's questions come first in the morning, "можно поменять
  // вечером"): the evening reminder still comes and asks to check them, if it fires in the evening. The day's mark is
  // kept, because the queue is rebuilt again later in the day (an app start at 18:00).
  const checkTonight = await (async () => {
    if (!todayFilled || getUiMode() !== "new") return false;
    try {
      const { EVENING_AT } = await import("@/lib/pathSteps");
      const today = localISODate(now);
      if (now.getHours() < EVENING_AT) localStorage.setItem(ANSWERED_EARLY_KEY, today);
      return localStorage.getItem(ANSWERED_EARLY_KEY) === today && hour >= EVENING_AT;
    } catch { return false; }
  })();

  // Pull active trackers so each day's notification can surface a
  // specific question from the user's own list. Rotating through the
  // trackers puts a real prompt on the lock screen — "Did you sleep
  // well today?" pulls far harder than the generic "Time to check in"
  // it replaces. Snapshot up-front so the loop stays pure.
  //
  // The 60-day queue is baked from THIS snapshot: a tracker added
  // later won't appear in scheduled notifications until the next
  // scheduleNotification() call (cold start, session complete, or a
  // settings change). Acceptable tradeoff for keeping the pipeline
  // simple — the queue is rebuilt often enough in practice.
  // the two partner-harm questions never rotate onto the lock screen (Nov 9 2026)
  const allActive = (await getTrackers()).filter((t) => !t.archived);
  if (calendarOnly(allActive)) return []; // only the period calendar: no evening questions, so nothing to remind of
  const activeTrackers = allActive.filter((t) => !HOME_HARM_IDS.has(matchTemplateIdByTitle(t.title) ?? ""));
  // how many the evening really asks: no follow-ups (they come only after their question's answer: "Heavy flow?",
  // a try for a link's days) and no Play cards
  const { askedAfter } = await import("@/lib/pathSteps");
  const marked = markedPeriod(allActive)?.id; // period days are marked, not asked
  const askedCount = allActive.filter((t) => t.source !== "play" && t.id !== marked && !askedAfter(t, allActive)).length || allActive.length;
  // how close she is to the next things, for the new screens' reminders
  // the first reminder may say when the week's report comes, counted for the evening it fires (today's
  // slot may have passed: then it's tomorrow's count, Nov 10 2026); later ones don't (that count follows
  // the calendar, so it would be out of date by then; calendar weeks, Nov 9 2026).
  // Words typed in "Why?" are kept as notes but aren't notes she wrote (Nov 10 2026): not counted.
  const progressData = getUiMode() === "new"
    ? await (async () => {
      try {
        const [all, entries, notes] = await Promise.all([getTrackers(), getEntries(), getNotes()]);
        return { all, entries, notes: notes.filter((n) => !n.reasonFor).length };
      } catch { return null; }
    })()
    : null;
  const progressFirstAt = (at: Date): string[] => {
    try { return progressData ? progressLines(progressData.all, progressData.entries, progressData.notes, { at }) : []; } catch { return []; }
  };
  const progress: string[] = (() => {
    try { return progressData ? progressLines(progressData.all, progressData.entries, progressData.notes, { weekReport: false }) : []; } catch { return []; }
  })();

  // Language-sensitive fallback strings, resolved in the user's
  // CURRENT UI language at schedule time. iOS stores the literal
  // string with the notification, so a later language switch needs
  // another reschedule to update — that's why callers re-run this on
  // memap-language-changed.
  const fallbackTitle = i18n.t("notifications.dailyTitle");
  const fallbackBody = i18n.t("notifications.dailyBody");
  // Short call-to-action for the body when the title carries the
  // actual question. Lock-screen body copy is small; keep it tight
  // ("Answer in one swipe" / "Ответь одним свайпом").
  const promptBody = i18n.t("notifications.dailyPromptBody");

  type ScheduledNotification = Push;
  const notifications: ScheduledNotification[] = [];

  for (let offset = 0; offset < DAYS_AHEAD; offset++) {
    const fireAt = new Date(now);
    fireAt.setDate(now.getDate() + offset);
    fireAt.setHours(hour, minute, 0, 0);

    // Skip past times (today's slot when it's already past, or any
    // earlier day in the window).
    if (fireAt <= now) continue;
    // Skip today if user already filled everything for today — no
    // point reminding them to do something they've done. Unless that was in the morning: then the evening one asks
    // whether the day changed anything (Dec 6 2026).
    if (offset === 0 && todayFilled) {
      if (checkTonight) notifications.push({
        id: dateToNotificationId(fireAt),
        title: i18n.t("notifications.checkTitle"),
        body: i18n.t("notifications.checkBody"),
        schedule: { at: fireAt, allowWhileIdle: true },
        extra: { kind: "evening_check", variant: "check" },
      });
      continue;
    }

    // Rotate through active trackers so day N picks tracker N % length.
    // Deterministic rotation (not random) so the sequence feels
    // intentional and the same tracker doesn't repeat two days in a
    // row when several are available.
    let dayTitle = fallbackTitle;
    let dayBody = fallbackBody;
    if (activeTrackers.length > 0) {
      const tracker = activeTrackers[offset % activeTrackers.length];
      const rawQuestion = (tracker.questionText ?? "").trim();
      const localizedQuestion = rawQuestion
        ? localizeTrackerQuestion(rawQuestion, tracker.title)
        : "";
      const localizedTitle = localizeTrackerTitle(tracker.title);
      // Title carries the SHORT tracker label ("Работа" / "Sleep") so
      // the lock-screen banner never truncates it — iOS caps titles
      // at ~30 characters. Body carries the full question plus the
      // "Answer in one swipe" nudge on the next line; iOS renders 2-4
      // lines of body depending on style, so even the long questions
      // read clean instead of ending in an ellipsis mid-word.
      //
      // Fallback: if the tracker was saved without a questionText
      // (older records), the body degrades to just the prompt line;
      // the title still tells the reader which tracker fired.
      dayTitle = localizedTitle;
      dayBody = localizedQuestion
        ? `${localizedQuestion}\n${promptBody}`
        : promptBody;
      // Questions can be private ("A fight with your partner?"), so the lock screen shows only how much there is.
      // The old look too since Nov 12 2026 (her call): its rotating question opened the evening from the first
      // question, not the named one.
      {
        // a warm line that changes from day to day, not just "MeMap" (Nov 8 2026)
        dayTitle = i18n.t(`notifications.dayTitle${(fireAt.getDate() % 5) + 1}`);
        const today = i18n.t("notifications.privateBody", {
          count: askedCount,
          min: Math.max(1, Math.round((askedCount * 4) / 60)),
        });
        // How close she is (Nov 6 2026, src/lib/reminderLines.ts): the first reminder
        // says the closest thing; after it, every other day, the next ones in turn.
        // Each stays true until she answers again (which reschedules them all).
        const k = notifications.length;
        const line = k === 0 ? progressFirstAt(fireAt)[0] ?? null : progress.length === 0 ? null : k % 2 === 0 ? progress[(k / 2) % progress.length] : null;
        dayBody = line ? `${line}\n${today}` : today;
      }
    }

    notifications.push({
      id: dateToNotificationId(fireAt),
      title: dayTitle,
      body: dayBody,
      schedule: { at: fireAt, allowWhileIdle: true },
      // which words: the title's turn and whether a "how close" line was in it
      extra: { kind: "evening", variant: getUiMode() === "new" ? `title${(fireAt.getDate() % 5) + 1}${dayBody.includes("\n") ? "+progress" : ""}` : "question" },
    });
  }

  return notifications;
};
//   - after the user finishes a session (so today gets cancelled)
//   - after settings change (time / enabled flag)
//   - after the UI language changes
// It cancels everything, then schedules the next DAYS_AHEAD days,
// skipping today if today is already fully filled.
export const scheduleNotification = async (
  settings: NotificationSettings,
): Promise<void> => {
  // Kill old schedule no matter what — keeps state consistent.
  await cancelNotification();

  // a try with its own reminder counts even when the evening one is off
  const tries = tryPlan(await getEntries().catch(() => []), new Set((await getTrackers().catch(() => [] as Tracker[])).filter((t) => HOME_HARM_IDS.has(matchTemplateIdByTitle(t.title) ?? "")).map((t) => t.id)));
  // the first payment after the free month (plus.ts): said ahead, and never a reason of its own to ask the phone
  const plusPush = (await plusReminderOn()) ? plusPlan() : [];
  if (!settings.enabled && tries.length === 0 && plusPush.length === 0) return;

  const granted = await requestNotificationPermission();
  if (!granted) return;

  if (Capacitor.getPlatform() === "web") {
    // Web: no per-day scheduling. The setting is just remembered for
    // when the user installs the native app.
    return;
  }

  const notifications = [...(settings.enabled ? await reminderPlan(settings) : []), ...tries, ...plusPush];

  if (notifications.length > 0) {
    await LocalNotifications.schedule({ notifications });
  }
};

/** The phone lets MeMap send the reminder before the first payment. */
export const plusReminderOn = async (): Promise<boolean> => { try { return (await phoneAllows()) === "granted"; } catch { return false; } };
/** "The free month ends in 3 days", at noon; none when it won't be charged (cancelled) or the day has passed. */
export const plusPlan = (): Push[] => {
  const s = plusState();
  if (!s?.active || !s.trial || s.renews === false || !s.until) return [];
  const at = new Date(s.until); at.setDate(at.getDate() - REMIND_BEFORE); at.setHours(12, 0, 0, 0);
  if (at.getTime() <= Date.now()) return [];
  const price = s.price ? i18n.t((s.next ?? s.plan) === "month" ? "plus.perMonth" : "plus.perYear", { price: s.price }) : "";
  const date = formatDate(new Date(s.until), i18n.language, { day: "numeric", month: "long" });
  return [{ id: TRY_ID_OFFSET + 1, title: i18n.t("plus.pushTitle", { count: REMIND_BEFORE }), body: price ? i18n.t("plus.pushBody", { date, price }) : i18n.t("plus.pushBodyNoPrice", { date }),
    schedule: { at, allowWhileIdle: true }, extra: { kind: "plus" } }];
};

/** A test's push for day k (Nov 8 2026, her: "дурацкое уведомление… у нас есть возможность сделать
 *  нормальные красивые ответы, мотивации"): the first day, the days between (four turns of words,
 *  a weekly goal its own), a week done, two days left, the last day. Her step in her words. */
const tryWords = (x: Experiment, k: number): { title: string; body: string; key: string } => {
  const key0 = k === 1 ? "start" : k === EXPERIMENT_DAYS ? "last" : k === EXPERIMENT_DAYS - 1 ? "twoLeft" : k === 8 ? "half"
    : x.perWeek && k % 2 === 0 ? "goal" : `mid${(k % 4) + 1}`;
  // a night step is asked about the next evening (Nov 10 2026): "tomorrow evening", not "this evening"
  const key = x.night && (key0 === "start" || key0 === "mid3") ? `${key0}Night` : x.later && key0 === "start" ? "startLater" : key0;
  // the weekly goal is counted by its own number (its plural follows it: "3 раза", "5 раз")
  const o = { k, count: key === "goal" ? x.perWeek ?? 1 : EXPERIMENT_DAYS, left: EXPERIMENT_DAYS + 1 - k };
  const day = i18n.t(`notifications.try.${key}`, o);
  // today's step on top ("Не забудь потренироваться сегодня"); her own plan in her words under a kind title
  const today = testTodayOf(x.change, x);
  // the step in the body, which wraps: a title is one line on the lock screen and the step was cut (Nov 12 2026)
  return today
    ? { title: i18n.t("notifications.try.homeTitle"), body: `${today}. ${day}`, key }
    : { title: i18n.t("notifications.try.ownTitle"), body: `${i18n.t("notifications.try.ownPlan", { plan: testNameOf(x.change) })} ${day}`, key };
};

/** The try's reminders (board 65): one a day at its time, until the last day; kind words only. */
export const tryPlan = (entries: TrackerEntry[] = [], homeIds: Set<string> = new Set()): Push[] => {
  const out: Push[] = [];
  const trackers = getTrackersNow();
  // Tries for period days (her note, Dec 28 2026: the water one came every day of the month): a push only on days that are
  // marked, from today to where the mark reaches; it is built again when a period is marked as started or ended
  const periodDays = [...periodDaysAhead(trackers, entries)].sort();
  const everyDay = new Map<string, Set<string>>();
  for (const x of [...runningExperiments().slice(0, 8), ...keptExperiments()]) {
    const k = ideaOf(x.change);
    if (!k || !x.remind || periodTry(x, trackers)) continue;
    const days = everyDay.get(k) ?? new Set<string>();
    for (const d of periodDays) if (x.reviewed || (d >= x.start && Math.round((Date.parse(d) - Date.parse(x.start)) / 86_400_000) < EXPERIMENT_DAYS)) days.add(d);
    everyDay.set(k, days);
  }
  const periodPushes = (x: Experiment, slot: number) => {
    const [h, m] = x.remind!.split(":").map(Number);
    for (const d of periodDays) {
      const at = new Date(d + "T00:00:00"); at.setHours(h || 0, m || 0, 0, 0);
      if (at.getTime() <= Date.now() || skip(x, at)) continue;
      const k = ideaOf(x.change) ?? scopedIdeaOf(x.change);
      if (k && everyDay.get(k)?.has(localISODate(at))) continue; // the same step for every day already reminds that day
      const n = (at.getDate() % 3) + 1;
      const line = i18n.t(`notifications.try.period${n}`), own = scopedStepOf(x.change);
      const step = k === "warmPad" ? i18n.t("period.warmPadToday") : k ? i18n.t(`experiment.idea.${k}.today`) : own ? own.charAt(0).toUpperCase() + own.slice(1) : null;
      out.push({ id: dateToNotificationId(at) + TRY_ID_OFFSET + slot * 50_000_000, title: i18n.t("notifications.try.homeTitle"),
        // the step alone: nothing about a period on the lock screen
        body: step ? `${step}. ${line}` : line,
        schedule: { at, allowWhileIdle: true }, extra: { kind: x.reviewed ? "test_kept" : "test", variant: `days${n}`, test: x.id } });
    }
  };
  // a test started from a partner shouting or saying hurtful things (before Nov 9 2026): a neutral line only
  const homeTest = (x: Experiment) => (!!x.from && homeIds.has(x.from)) || ideaOf(x.change) === "sayHurt";
  const neutral = () => ({ title: i18n.t("notifications.try.homeTitle"), body: i18n.t("notifications.try.homeBody") });
  // no push on a day already done ("yes" today), nor for the rest of a week whose goal is met (Nov 8 2026)
  const now = new Date(), todayIso = localISODate(now);
  const monday = localISODate(new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7)));
  const sunday = localISODate(new Date(now.getFullYear(), now.getMonth(), now.getDate() + (6 - ((now.getDay() + 6) % 7))));
  const yesOn = (x: Experiment, from: string, to: string) => entries.filter((e) => e.trackerId === x.trackerId && doneBy(x, e.value) && e.date >= from && e.date <= to).length;
  const skip = (x: Experiment, at: Date) => {
    const d = localISODate(at);
    // a night test's "yes" today is about last night: tonight's push still comes
    if (!x.night && d === todayIso && yesOn(x, todayIso, todayIso) > 0) return true;
    // a try for a link's days: today's answer already says this isn't one of them
    const s = scopeOf(x, trackers), said = s && d === todayIso ? entries.find((e) => e.trackerId === s.trackerId && e.date === d)?.value : undefined;
    if (s && said !== undefined && said !== s.yes) return true;
    return !!x.perWeek && d >= monday && d <= sunday && yesOn(x, monday, todayIso) >= x.perWeek;
  };
  fixDefaultReminders((x) => smartRemindTime(ideaOf(x.change), testNameOf(x.change)));
  // every running test (one per island); each its own id range
  runningExperiments().slice(0, 8).forEach((x, i) => {
    if (!x.remind) return;
    if (periodTry(x, trackers)) { periodPushes(x, i); return; }
    const [h, m] = x.remind.split(":").map(Number);
    const start = new Date(x.start + "T00:00:00");
    for (let k = 1; k <= EXPERIMENT_DAYS; k++) {
      const at = new Date(start); at.setDate(start.getDate() + k - 1); at.setHours(h || 0, m || 0, 0, 0);
      if (at.getTime() <= Date.now() || skip(x, at)) continue;
      const w = homeTest(x) ? { ...tryWords(x, k), ...neutral() } : tryWords(x, k);
      out.push({ id: dateToNotificationId(at) + TRY_ID_OFFSET + i * 50_000_000, title: w.title, body: w.body, schedule: { at, allowWhileIdle: true }, extra: { kind: x.same ? "goal" : "test", variant: w.key, test: x.id } });
    }
  });
  // kept going after the two weeks ("Продолжим в том же духе?" — yes): the reminder goes on, a week
  // ahead at a time (rebuilt on every start and after every answer)
  keptExperiments().filter((x) => !!x.remind).slice(0, 6).forEach((x, i) => {
    if (periodTry(x, trackers)) { periodPushes(x, 8 + i); return; }
    const [h, m] = x.remind!.split(":").map(Number);
    for (let d = 0; d < 7; d++) {
      const at = new Date(); at.setDate(at.getDate() + d); at.setHours(h || 0, m || 0, 0, 0);
      if (at.getTime() <= Date.now() || skip(x, at)) continue;
      const kk = `keep${(at.getDate() % 4) + 1}`;
      const body = i18n.t(`notifications.try.${x.night && kk === "keep3" ? "keep3Night" : kk}`);
      const today = testTodayOf(x.change, x);
      const quiet = homeTest(x) ? neutral() : null;
      out.push({
        id: dateToNotificationId(at) + TRY_ID_OFFSET + (8 + i) * 50_000_000,
        title: quiet ? quiet.title : today ? i18n.t("notifications.try.homeTitle") : i18n.t("notifications.try.ownTitle"),
        body: quiet ? quiet.body : today ? `${today}. ${body}` : `${i18n.t("notifications.try.ownPlan", { plan: testNameOf(x.change) })} ${body}`,
        schedule: { at, allowWhileIdle: true },
        extra: { kind: "test_kept", variant: `keep${(at.getDate() % 4) + 1}`, test: x.id },
      });
    }
  });
  return out;
};

/** A scheduled push; `extra` says what kind it is and which words, for "which pushes bring people back". */
export type Push = { id: number; title: string; body: string; schedule: { at: Date; allowWhileIdle: boolean }; extra?: Record<string, string | number> };

const getNotifiedCycles = (): Record<string, string> => {
  try {
    return JSON.parse(localStorage.getItem(NOTIFIED_CYCLES_KEY) ?? "{}");
  } catch {
    return {};
  }
};

const saveNotifiedCycles = (data: Record<string, string>) => {
  localStorage.setItem(NOTIFIED_CYCLES_KEY, JSON.stringify(data));
};

const fireThresholdNotification = async (tracker: Tracker) => {
  const emoji = getTrackerEmoji(tracker.title);
  const title = i18n.t("notifications.thresholdTitle", { emoji });

  // Localise the tracker's title and action (adviceAboveThreshold) into
  // the active language. Stored values may be in either language depending
  // on when/where the tracker was created; the localize helpers map
  // through the EN↔RU pair tables and pass through unchanged for custom
  // user-typed text.
  const localizedTitle = localizeTrackerTitle(tracker.title);
  const rawAction = (tracker.adviceAboveThreshold ?? "").trim();
  const action = rawAction ? localizeTrackerAdvice(rawAction) : "";

  // If the tracker has a user-defined action ("Action when pattern hits"),
  // surface it directly in the notification body — that's the whole point
  // of asking the user to write one. Without an action, fall back to the
  // generic "time to act" wording.
  // a partner shouting or saying hurtful things: no question and no plan on the lock screen (NNEDV Safety Net:
  // a partner may look at the phone; Nov 9 2026)
  const privateRule = HOME_HARM_IDS.has(matchTemplateIdByTitle(tracker.title) ?? "");
  const body = privateRule
    ? i18n.t("notifications.thresholdBodyPrivate")
    : action
    ? i18n.t("notifications.thresholdBodyWithAction", {
        title: localizedTitle,
        threshold: tracker.threshold,
        action,
      })
    : i18n.t("notifications.thresholdBody", {
        title: localizedTitle,
        threshold: tracker.threshold,
      });

  if (Capacitor.getPlatform() === "web") {
    if ("Notification" in window && Notification.permission === "granted") {
      try {
        new Notification(title, { body, tag: `threshold-${tracker.id}` });
      } catch {
        // ignore
      }
    }
    return;
  }

  try {
    await LocalNotifications.schedule({
      notifications: [
        {
          id: 1000 + Math.floor(Math.random() * 100000),
          title,
          body,
          schedule: { at: new Date(Date.now() + 1000) },
          extra: { kind: "rule", tracker: tracker.id },
        },
      ],
    });
  } catch (error) {
    console.error("Threshold notification error", error);
  }
};

export const checkThresholdAlerts = async (
  trackers: Tracker[],
  entries: TrackerEntry[]
): Promise<void> => {
  const settings = getNotificationSettings();
  if (!settings.thresholdAlerts) return;

  const notified = getNotifiedCycles();
  let dirty = false;

  for (const tracker of trackers) {
    if (tracker.archived) continue;
    // the same rule as the lighthouses: answered days, never "no rule" (threshold 0 fired here before),
    // never a question onboarding added (Nov 9 2026)
    if (!isLit(tracker, entries)) continue;

    const cycleKey = tracker.cycleStartDate ?? "initial";
    if (notified[tracker.id] === cycleKey) continue;

    await fireThresholdNotification(tracker);
    notified[tracker.id] = cycleKey;
    dirty = true;
  }

  if (dirty) saveNotifiedCycles(notified);
};

export const clearThresholdNotification = (trackerId: string): void => {
  const notified = getNotifiedCycles();
  delete notified[trackerId];
  saveNotifiedCycles(notified);
};