/**
 * May the app send statistics (Mixpanel) and crash reports (Sentry)? Dec 26 2026, her "Да, делай".
 *
 * WHY. California (from Jan 1 2027), Texas and a few other places make every app ask the phone which age group its owner
 * is in. Apple knows it from the Apple Account; MeMap asks only where Apple says such a law applies, and never asks the
 * person anything itself. For someone under 18 nothing is sent to Mixpanel, Sentry or Meta. The app looks and works the
 * same for everyone.
 *
 * WHAT COMES HERE. Only "yes" or "no". The age group stays on the native side and isn't kept there either (MeMapAge in
 * ios/App/App/AppDelegate.swift, which also starts or holds the Meta SDK by the same answer).
 *
 * HOW IT WAITS. An iPhone that has answered "yes" before starts everything at once, as always, and Apple is asked again
 * behind it. The very first start waits for the answer, usually a moment: what happens meanwhile is held in memory and
 * goes out after a "yes", or is thrown away after a "no". Older iPhones, Android and the browser are a "yes" at once.
 */
import { Capacitor, registerPlugin } from "@capacitor/core";

type Answer = "yes" | "no";
interface AgePlugin {
  /** at once: what is known from the last start; "wait" = never answered yet */
  known(): Promise<{ send: Answer | "wait" }>;
  /** Apple's answer for this start */
  answer(): Promise<{ send: Answer }>;
}
const Native = registerPlugin<AgePlugin>("MeMapAge");

/** Enough for a first start; an answer that never comes must not fill the memory. */
const MAX_HELD = 200;

let sending: "waiting" | Answer = "waiting";
let asked = false;
const listeners: { start: () => void; stop: () => void }[] = [];
let held: (() => void)[] = [];

const safely = (fn: () => void) => { try { fn(); } catch { /* statistics never break the app */ } };

const settle = (next: Answer) => {
  if (next === sending) return;
  const before = sending;
  sending = next;
  const waiting = held;
  held = [];
  if (next === "yes") { listeners.forEach((l) => safely(l.start)); waiting.forEach(safely); }
  else if (before === "yes") listeners.forEach((l) => safely(l.stop));
};

/** Asked once per start, as early as possible (main.tsx). */
export const askAge = (
  native: AgePlugin = Native,
  onIphone: boolean = Capacitor.isNativePlatform() && Capacitor.getPlatform() === "ios",
): Promise<void> => {
  if (asked) return Promise.resolve();
  asked = true;
  if (!onIphone) { settle("yes"); return Promise.resolve(); }
  return (async () => {
    try {
      const { send } = await native.known();
      if (send !== "wait") settle(send);
      settle((await native.answer()).send);
    } catch {
      // the iPhone side never refuses; a build without it (codemagic.yaml stops such a build) works as before this file
      if (sending === "waiting") settle("yes");
    }
  })();
};

/** Mixpanel and Sentry say here how they start and how they stop. Starts at once when the answer is already "yes". */
export const whenMaySend = (start: () => void, stop: () => void): void => {
  listeners.push({ start, stop });
  if (sending === "yes") safely(start);
};

/** True while there is no answer yet: `later` is kept and runs after a "yes". */
export const holdForAnswer = (later: () => void): boolean => {
  if (sending !== "waiting") return false;
  if (held.length < MAX_HELD) held.push(later);
  return true;
};

export const sendsNothing = (): boolean => sending === "no";

/** Test seam. */
export const resetAgeForTests = (): void => { sending = "waiting"; asked = false; listeners.length = 0; held = []; };
