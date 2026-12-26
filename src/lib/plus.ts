/**
 * MeMap Plus (her decisions, Dec 24–25 2026): a subscription with a free first month offered right after onboarding.
 *
 * WHAT IS FREE FOR EVERYONE: the evening with 5 questions (src/lib/freeVersion.ts), all days, the early finding, the
 * first link, the first try in What helps, backup and iCloud. PLUS: every other link, more tries, When to act, as many
 * questions as wanted, the reports (the week's, the PDF of the days) and the year ("отчеты врапы тоже платно будет").
 *
 * WHO NEVER PAYS:
 * - whoever had MeMap before Plus ("пусть им всегда будет бесплатно"). Known in three ways, any one is enough: MeMap had
 *   already been used on this phone when the first version with Plus started; Apple says the first download was an older
 *   build (AppTransaction, iOS 16+, survives deleting the app and a new phone); the days that came back from iCloud
 *   began before Plus (iOS 15).
 * - the 27 countries of the EU: Plus is not sold there, so everything is open and nothing is said about paying.
 *
 * WHEN IN DOUBT, OPEN. Until the App Store has answered at least once, or when it has nothing to sell here, nothing is
 * locked. The last answer is kept, so an evening without internet looks like the evening before.
 *
 * Two kinds of help are never locked, whoever asks: a partner who shouts or says hurtful things (supportLines.ts) and
 * the hard-day screens.
 *
 * The iPhone side is MeMapPlusPlugin in ios/App/App/AppDelegate.swift (StoreKit 2, no other company's code).
 */
import { Capacitor, registerPlugin } from "@capacitor/core";
import type { AnalyticsEvent } from "./analytics";

export type PlusPlan = "year" | "month";
/** The product ids created in App Store Connect; the same two in AppDelegate.swift. */
export const PLUS_IDS: Record<PlusPlan, string> = { year: "com.uliana.memap.plus.year", month: "com.uliana.memap.plus.month" };

/** The number of the first build sold with Plus (build numbers are the build's time in seconds, codemagic.yaml): whoever
 *  downloaded an older one keeps everything free. SET IT AGAIN TO THE DAY OF THE BUILD THAT GOES TO THE APP STORE. Now:
 *  Dec 26 2026, the first TestFlight build with Plus (2.1.0). */
export const PLUS_FIRST_BUILD = 1_798_243_200;

const EU = new Set(["AUT", "BEL", "BGR", "HRV", "CYP", "CZE", "DNK", "EST", "FIN", "FRA", "DEU", "GRC", "HUN", "IRL", "ITA", "LVA", "LTU", "LUX", "MLT", "NLD", "POL", "PRT", "ROU", "SVK", "SVN", "ESP", "SWE"]);

export interface PlusTrial { unit: "day" | "week" | "month" | "year"; n: number }
export interface PlusProduct {
  plan: PlusPlan;
  /** as the App Store writes it for this person: "$29.99", "2 990 ₽" */
  price: string;
  /** a year's price for one month, written the same way */
  perMonth?: string;
  /** the price as a number, only to work out how much a year saves */
  value: number;
  /** free time first, when this person can still have it */
  trial: PlusTrial | null;
}
interface NativeStatus {
  active: boolean;
  id?: string;
  trial?: boolean;
  /** ms */
  until?: number;
  renews?: boolean;
  /** the product it goes on with after "until", when another plan was picked */
  next?: string;
  /** the App Store country, three letters */
  country?: string;
  /** the build this Apple account downloaded first; only from the real App Store */
  firstBuild?: string;
  sandbox?: boolean;
}
interface NativeProduct { id: string; price: string; perMonth?: string; value: number; trialUnit?: PlusTrial["unit"]; trialCount?: number }
interface PlusPlugin {
  status(): Promise<NativeStatus>;
  products(): Promise<{ products: NativeProduct[] }>;
  purchase(o: { id: string }): Promise<{ done: boolean; cancelled?: boolean; pending?: boolean }>;
  restore(): Promise<void>;
  manage(): Promise<void>;
  addListener(event: "changed", fn: () => void): Promise<unknown>;
}

/** What is known about this person, kept between starts. */
export interface PlusState {
  /** Plus can be bought here */
  sold: boolean;
  /** had MeMap before Plus */
  gift: boolean;
  active: boolean;
  plan?: PlusPlan;
  trial?: boolean;
  until?: number;
  renews?: boolean;
  /** the other plan, when it takes over after "until" */
  next?: PlusPlan;
  /** what is paid after "until", as the App Store writes it */
  price?: string;
  sandbox?: boolean;
}

const KEY = "memap_plus_state";
/** "before" = MeMap was used on this phone before Plus; else the moment it arrived here */
const ARRIVED = "memap_plus_arrived";
/** The owner's switch, and the checks' (Settings → Data & privacy, after 7 taps on the version): look at Plus as someone
 *  who has just come. Works only where nothing real is sold: a TestFlight build or the browser. */
export const PLUS_AS_NEW = "memap_plus_as_new";
/** The browser has no App Store; the checks and the owner's switch put a pretend one here. */
export const PLUS_MOCK = "memap_plus_mock";
export const PLUS_EVENT = "memap-plus-changed";
/** Plus has ended: said once, calmly (PlusHost). */
export const PLUS_ENDED = "memap_plus_ended";
/** Kept when everything on the phone is deleted: that someone had MeMap before Plus. */
export const PLUS_KEEP_KEYS = [ARRIVED];

const get = (k: string): string | null => { try { return localStorage.getItem(k); } catch { return null; } };
const set = (k: string, v: string | null) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* storage full: asked again next time */ } };

/** The first start of a version with Plus: was MeMap used here before? Called before anything else is written. */
export const markArrival = () => {
  if (get(ARRIVED)) return;
  let had = !!get("memap_first_open") || !!get("memap_door") || get("memap_tour_seen") === "true";
  try { had = had || (JSON.parse(get("memap_entries") ?? "[]") as unknown[]).length > 0; } catch { /* unreadable: the other signs */ }
  set(ARRIVED, had ? "before" : new Date().toISOString());
};

const read = (): PlusState | null => { try { return JSON.parse(get(KEY) ?? "null") as PlusState | null; } catch { return null; } };
export const plusState = read;

const asNew = () => get(PLUS_AS_NEW) === "1";
/** Did this person have MeMap before Plus? */
const hadBefore = (s: NativeStatus): boolean => {
  if (asNew() && (s.sandbox || Capacitor.getPlatform() === "web")) return false;
  if (get(ARRIVED) === "before") return true;
  const first = Number(s.firstBuild);
  if (!s.sandbox && Number.isFinite(first) && first > 0 && first < PLUS_FIRST_BUILD) return true;
  // onboarding was done before MeMap arrived on this phone: days back from iCloud, begun before Plus
  const began = Date.parse(get("memap_onboarded_at") ?? ""), arrived = Date.parse(get(ARRIVED) ?? "");
  return began < arrived && began < PLUS_FIRST_BUILD * 1000;
};

export type PlusAccess =
  /** nothing is sold here, or not known yet: everything is open, nothing is said */
  | "open"
  /** had MeMap before Plus: everything is open, for good */
  | "gift"
  /** the free month or a paid subscription */
  | "plus"
  /** the free version */
  | "free";
export const plusAccess = (): PlusAccess => {
  const s = read();
  if (!s) return "open";
  if (s.active) return "plus";
  if (s.gift) return "gift";
  return s.sold ? "free" : "open";
};
export const isFree = () => plusAccess() === "free";

// --- the App Store ------------------------------------------------------------

type Mock = { status?: Partial<NativeStatus>; products?: NativeProduct[]; buy?: "ok" | "cancel" | "pending" | "fail" };
const mock = (): Mock | null => { try { return JSON.parse(get(PLUS_MOCK) ?? "null") as Mock | null; } catch { return null; } };
export const MOCK_PRODUCTS: NativeProduct[] = [
  { id: PLUS_IDS.year, price: "$29.99", perMonth: "$2.50", value: 29.99, trialUnit: "month", trialCount: 1 },
  { id: PLUS_IDS.month, price: "$4.99", value: 4.99, trialUnit: "month", trialCount: 1 },
];
const web: PlusPlugin = {
  status: async () => ({ active: false, country: "USA", ...(mock()?.status ?? {}) }),
  products: async () => ({ products: mock() ? mock()!.products ?? MOCK_PRODUCTS : [] }),
  purchase: async ({ id }) => {
    const m = mock();
    if (m?.buy === "fail") throw new Error("mock");
    if (!m || m.buy === "cancel") return { done: false, cancelled: true };
    if (m.buy === "pending") return { done: false, pending: true };
    // the other plan takes over when the time already open ends, as in the App Store
    if (m.status?.active) { set(PLUS_MOCK, JSON.stringify({ ...m, status: { ...m.status, renews: true, next: id } })); return { done: true }; }
    const p = (m.products ?? MOCK_PRODUCTS).find((x) => x.id === id);
    const until = new Date(); until.setMonth(until.getMonth() + 1);
    set(PLUS_MOCK, JSON.stringify({ ...m, status: { ...m.status, active: true, id, trial: !!p?.trialUnit, until: until.getTime(), renews: true } }));
    return { done: true };
  },
  restore: async () => undefined,
  manage: async () => undefined,
  addListener: async () => undefined,
};
const Native = registerPlugin<PlusPlugin>("MeMapPlus", { web: () => web });
const hasStore = () => Capacitor.getPlatform() === "ios" || (Capacitor.getPlatform() === "web" && !!mock());

const planOf = (id?: string): PlusPlan | undefined => (id === PLUS_IDS.year ? "year" : id === PLUS_IDS.month ? "month" : undefined);

let products: PlusProduct[] = [];
/** What is on sale, the year first; empty until the App Store has answered. */
export const plusProducts = () => products;
const UNITS = ["day", "week", "month", "year"];

/** What changed since the last answer, for Mixpanel: only the fact, never a price or a name. */
const told = (was: PlusState | null, now: PlusState): [AnalyticsEvent, Record<string, string | number | boolean>][] => {
  const out: [AnalyticsEvent, Record<string, string | number | boolean>][] = [];
  if (!was) return out; // a new phone with a subscription from before: nothing has happened now
  if (now.active && !was.active) out.push(["plus_started", { plan: now.plan ?? "", trial: !!now.trial }]);
  // the first money: the free month went over into a paid one, or it was paid from the start
  if (now.active && !now.trial && (!was.active || was.trial)) out.push(["plus_paid", { plan: now.plan ?? "", after_trial: !!was.trial }]);
  if (now.active && was.active && was.renews !== false && now.renews === false) out.push(["plus_cancelled", { plan: now.plan ?? "", trial: !!now.trial }]);
  if (!now.active && was.active) out.push(["plus_ended", { plan: was.plan ?? "", trial: !!was.trial }]);
  return out;
};

let running: Promise<PlusState | null> | null = null;
/** Ask the App Store what this person has and what is on sale. Quiet: no window ever comes from this. */
export const refreshPlus = (): Promise<PlusState | null> => {
  if (!hasStore()) return Promise.resolve(read());
  if (running) return running;
  running = (async () => {
    const was = read();
    try {
      const [s, list] = await Promise.all([Native.status(), Native.products().then((r) => r.products, () => null)]);
      if (list) {
        products = list.map((p): PlusProduct | null => {
          const plan = planOf(p.id);
          if (!plan) return null;
          const unit = UNITS.includes(p.trialUnit ?? "") ? p.trialUnit! : null;
          return { plan, price: p.price, perMonth: p.perMonth, value: p.value, trial: unit && p.trialCount ? { unit, n: p.trialCount } : null };
        }).filter((p): p is PlusProduct => !!p).sort((a, b) => (a.plan === b.plan ? 0 : a.plan === "year" ? -1 : 1));
      }
      const eu = !!s.country && EU.has(s.country);
      const plan = planOf(s.id), next = s.renews !== false && planOf(s.next) !== plan ? planOf(s.next) : undefined;
      const now: PlusState = {
        // no answer about the products (no internet): as it was
        sold: eu ? false : list ? products.length > 0 : was?.sold ?? false,
        gift: hadBefore(s),
        active: !!s.active,
        ...(s.active ? { plan, trial: !!s.trial, until: s.until, renews: s.renews !== false, ...(next ? { next } : {}), price: products.find((p) => p.plan === (next ?? plan))?.price ?? was?.price } : {}),
        ...(s.sandbox ? { sandbox: true } : {}),
      };
      set(KEY, JSON.stringify(now));
      if (was?.active && !now.active) set(PLUS_ENDED, "1"); else if (now.active) { set(PLUS_ENDED, null); set(OFFERED, "1"); } // a subscriber is past the first offer
      if (JSON.stringify(was) !== JSON.stringify(now)) window.dispatchEvent(new Event(PLUS_EVENT));
      const news = told(was, now);
      void import("./analytics").then(({ track, registerProps }) => {
        registerProps({ plus: plusAccess() });
        news.forEach(([name, props]) => track(name, props));
      });
      return now;
    } catch {
      return was; // no internet, or the App Store is busy: as it was
    } finally {
      running = null;
    }
  })();
  return running;
};

/** A fresh answer, not the one already on its way (it may be from before the purchase). */
const askAgain = async () => { if (running) await running; return refreshPlus(); };

export type BuyResult = "done" | "cancelled" | "pending" | "failed";
/** Apple's own window with the price; the app never sees a card. */
export const buyPlus = async (plan: PlusPlan): Promise<BuyResult> => {
  try {
    const r = await Native.purchase({ id: PLUS_IDS[plan] });
    if (r.pending) return "pending";
    if (!r.done) return r.cancelled ? "cancelled" : "failed";
    const s = await askAgain();
    return s?.active ? "done" : "failed";
  } catch {
    return "failed";
  }
};
/** "I already have it": the same Apple account on another phone. */
export const restorePlus = async (): Promise<boolean> => {
  try { await Native.restore(); } catch { /* cancelled, or nothing there */ }
  return !!(await askAgain())?.active;
};
/** Apple's page of this app's subscription: change it or cancel. */
export const managePlus = async () => { try { await Native.manage(); } catch { /* nothing to show */ } await askAgain(); };

/** At the start of the app, and each time it comes back to the front (a cancel or a renewal happens outside it). */
export const bootPlus = () => {
  if (!hasStore()) return;
  void refreshPlus();
  void Native.addListener("changed", () => { void refreshPlus(); });
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") void refreshPlus(); });
};

/** The free time this person can still have, from the plan it belongs to (the year first). */
export const plusTrial = (plan?: PlusPlan): PlusTrial | null => (plan ? products.find((p) => p.plan === plan) : products.find((p) => p.trial))?.trial ?? null;
/** The day the free time would end if it began now. */
export const trialEnd = (tr: PlusTrial, from = new Date()): Date => {
  const d = new Date(from);
  if (tr.unit === "day") d.setDate(d.getDate() + tr.n);
  else if (tr.unit === "week") d.setDate(d.getDate() + tr.n * 7);
  else if (tr.unit === "month") d.setMonth(d.getMonth() + tr.n);
  else d.setFullYear(d.getFullYear() + tr.n);
  return d;
};
/** Days before the first payment when MeMap reminds of it. */
export const REMIND_BEFORE = 3;

// --- the Plus screen (src/components/PlusHost.tsx) ------------------------------

/** Where the screen was opened from. */
export type PlusFrom = "start" | "links" | "try" | "act" | "questions" | "report" | "year" | "settings" | "ended";
/** Shows the Plus screen, with a line of why under its title if there is one; true when this person has everything open after it. */
export const askPlus = (from: PlusFrom, line?: string): Promise<boolean> => new Promise((resolve) => {
  if (!isFree()) { resolve(true); return; }
  window.dispatchEvent(new CustomEvent("memap-plus", { detail: { from, line, done: () => resolve(!isFree()) } }));
});

/** A subscriber's own screen: what they have, both plans and the way to cancel. */
export const showMyPlus = () => { window.dispatchEvent(new Event("memap-plus-mine")); };

const OFFERED = "memap_plus_offered";
/** The offer at the end of onboarding, once. Waits a moment for the App Store; with no answer it comes at the next
 *  start instead (PlusHost). */
export const offerPlusAtStart = async (): Promise<void> => {
  if (get(OFFERED) || !hasStore()) return;
  if (!products.length) await Promise.race([refreshPlus(), new Promise((r) => window.setTimeout(r, 2500))]);
  if (!isFree() || !products.length) return;
  set(OFFERED, "1");
  await askPlus("start");
};
export const plusOffered = () => !!get(OFFERED);
