// iCloud sync, the runner (her decision, Dec 2 2026). Started from main.tsx BEFORE the app's own code, so:
//   - an empty new phone signed into the same Apple ID is restored before the first screen (onboarding never
//     shows to someone who already has days), with one calm line that her days are here;
//   - every later write to a synced key is noticed the moment it happens (a watcher on localStorage), stamped and
//     sent a few seconds later;
//   - it syncs on launch, on coming back to the app, a few seconds after each save, and every 10 minutes while open.
// No iCloud on the phone, or iCloud off for MeMap: nothing changes in the app, Settings says so in one quiet line.
// The merge rules live in engine.ts, the key lists in keys.ts.
import { SYNC_KEY_SET } from "./keys";
import { PLUS_KEEP_KEYS } from "../plus";
import {
  applyRestoreOnly, isEmptyDevice, loadLedger, merge, observe, parseDoc, saveLedger,
  LEDGER_KEY, RESET_KEY, type Ledger, type Store,
} from "./engine";
import { pickBackend, type CloudBackend } from "./cloud";

export type SyncStatus =
  | "unsupported" // web, Android: no iCloud here
  | "checking"
  | "on"          // synced with her iCloud
  | "off"         // no iCloud account on the phone, or iCloud switched off for MeMap
  | "otherAccount" // the phone is signed into a different Apple ID than before: kept apart
  | "paused"      // owner tools put test data on this phone: never sent to iCloud
  | "error";      // the cloud copy could not be read, or comes from a newer MeMap

export const SYNC_EVENT = "memap-sync-state";
export const RESTORED_FLAG = "memap_sync_restored"; // sessionStorage: the "your days are back" line
export const PAUSED_KEY = "memap_sync_paused";

let status: SyncStatus = "checking";
let lastSync: number | null = null;
let backend: CloudBackend | null = null;
let applying = false;
let running: Promise<void> | null = null;
let again = false;
let saveTimer: ReturnType<typeof setTimeout> | null = null;
let observeTimer: ReturnType<typeof setTimeout> | null = null;
const dirty = new Map<string, number>();
/** the app's screens are running (a late restore then reloads them, so a half-done onboarding never stays) */
let started = false;
/** "Reset all data" was tapped and the page is restarting: a round already on its way stops before it writes here
 *  (it would put the cloud's days back into the emptied phone and drop the reset mark; seen Dec 3 2026) */
let halted = false;

export const getSyncStatus = () => ({ status, lastSync });

const setStatus = (s: SyncStatus) => {
  status = s;
  try { window.dispatchEvent(new CustomEvent(SYNC_EVENT, { detail: { status, lastSync } })); } catch { /* no window */ }
};

// localStorage through the original methods (the watcher below must not see the sync's own writes)
const proto = typeof Storage !== "undefined" ? Storage.prototype : null;
const rawSet = proto?.setItem;
const rawRemove = proto?.removeItem;
const ls = (): Storage => window.localStorage;
const store: Store = {
  getItem: (k) => ls().getItem(k),
  setItem: (k, v) => rawSet!.call(ls(), k, v),
  removeItem: (k) => rawRemove!.call(ls(), k),
};

const touched = (key: string) => {
  dirty.set(key, Date.now());
  if (!observeTimer) observeTimer = setTimeout(flushObserve, 0);
  requestSync(3000);
};

/** Stamps every key written since the last look, each with the time it was written. */
const flushObserve = () => {
  if (observeTimer) { clearTimeout(observeTimer); observeTimer = null; }
  if (!dirty.size) return;
  const ledger = loadLedger(store);
  for (const [key, at] of dirty) observe(store, ledger, at, key);
  dirty.clear();
  try { saveLedger(store, ledger); } catch { /* storage full: the next look stamps it */ }
};

let installed = false;
const installWatcher = () => {
  if (installed || !proto || !rawSet || !rawRemove) return;
  installed = true;
  proto.setItem = function (this: Storage, k: string, v: string) {
    rawSet.call(this, k, v);
    if (!applying && this === window.localStorage && SYNC_KEY_SET.has(k)) touched(k);
  };
  proto.removeItem = function (this: Storage, k: string) {
    rawRemove.call(this, k);
    if (!applying && this === window.localStorage && SYNC_KEY_SET.has(k)) touched(k);
  };
};

const withTimeout = <T,>(p: Promise<T>, ms: number): Promise<T> =>
  new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("timeout")), ms);
    p.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
  });

const paused = () => { try { return !!store.getItem(PAUSED_KEY); } catch { return false; } };

const EVENTS: Record<string, string[]> = {
  memap_entries: ["memap-entries-changed"],
  memap_trackers: ["memap-trackers-changed"],
  memap_link_order: ["memap-link-order"],
};
const announce = (keys: string[]) => {
  const names = new Set<string>(["memap-settings-changed", "memap-sync-applied"]);
  for (const k of keys) for (const e of EVENTS[k] ?? []) names.add(e);
  for (const n of names) { try { window.dispatchEvent(new Event(n)); } catch { /* fine */ } }
};

/** One round: look, load, merge, write here, save there (again on a conflict). */
const round = async (restore: boolean): Promise<void> => {
  if (!backend || paused() || halted) return;
  const st = await withTimeout(backend.status(), 15000);
  if (halted) return;
  if (st.state !== "available") { setStatus(st.state === "unknown" || st.state === "unavailable" ? (lastSync ? "on" : "off") : "off"); return; }
  for (let attempt = 0; attempt < 4; attempt++) {
    const got = await withTimeout(backend.load(), 30000);
    if (halted) return;
    let remote = null;
    if (got.exists) {
      if (got.unreadable || typeof got.data !== "string") { setStatus("error"); return; }
      const d = parseDoc(got.data);
      if (d === "unreadable" || d === "newer") { setStatus("error"); return; } // never overwrite what can't be read
      remote = d;
    }
    // the same synchronous stretch from here to the local write: no screen can write in between
    flushObserve();
    const ledger: Ledger = loadLedger(store);
    // a reset made on this phone and not yet in iCloud counts in every round, not only at launch
    const resetMark = Number(store.getItem(RESET_KEY) || 0);
    if (resetMark) ledger.resetAt = Math.max(ledger.resetAt ?? 0, resetMark);
    observe(store, ledger);
    if (st.account) {
      if (ledger.account && ledger.account !== st.account && remote) { setStatus("otherAccount"); return; }
      ledger.account = st.account;
    }
    const wasEmpty = isEmptyDevice(store);
    applying = true;
    let res;
    try {
      res = merge(store, ledger, remote, Date.now());
      if (restore && wasEmpty && remote) applyRestoreOnly(store, remote);
    } finally {
      applying = false;
    }
    ledger.lastSync = Date.now();
    saveLedger(store, ledger);
    const restored = wasEmpty && res.received > 0;
    if (restored) { try { sessionStorage.setItem(RESTORED_FLAG, "1"); } catch { /* no line, data is here */ } }
    if (res.changedKeys.length) announce(res.changedKeys);
    // the restore came after the first screen (slow network): the screens start again, on her days
    if (restored && started) setTimeout(() => window.location.reload(), 50);
    if (res.changedDoc) {
      const saved = await withTimeout(backend.save({ data: JSON.stringify(res.doc) }), 30000);
      if (halted) return;
      if (!saved.ok && saved.conflict) continue; // another device saved first: merge with its copy
      if (!saved.ok) { setStatus("error"); return; }
    }
    try { store.removeItem(RESET_KEY); } catch { /* fine */ }
    lastSync = ledger.lastSync;
    setStatus("on");
    return;
  }
};

const run = (restore = false): Promise<void> => {
  if (running) { again = true; return running; }
  running = round(restore)
    .catch(() => { if (status === "checking") setStatus("off"); /* offline: the next round tries again */ })
    .finally(() => {
      running = null;
      if (again) { again = false; requestSync(1000); }
    });
  return running;
};

/** Syncs soon (after each save), or right away (delay 0). */
export const requestSync = (delay = 0) => {
  if (!backend || paused() || halted) return;
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { saveTimer = null; void run(); }, delay);
};

/** Called first thing in main.tsx. Never throws; never takes longer than a few seconds. */
export const bootSync = async (): Promise<void> => {
  try {
    backend = pickBackend();
    if (backend) installWatcher();
    // "Reset all data" just happened here: from now on, everything older is gone on every device
    const ledger = loadLedger(store);
    const resetAt = Number(store.getItem(RESET_KEY) || 0);
    if (resetAt && !paused()) ledger.resetAt = Math.max(ledger.resetAt ?? 0, resetAt);
    observe(store, ledger);
    saveLedger(store, ledger);
    if (!backend) { setStatus("unsupported"); started = true; return; }
    if (paused()) { setStatus("paused"); started = true; return; }
    if (isEmptyDevice(store) && !resetAt) {
      // a new phone: its days come first, then the app (at most a few seconds)
      await withTimeout(run(true), 6000).catch(() => undefined);
      started = true;
    } else {
      started = true;
      setTimeout(() => requestSync(), 1200);
    }
    document.addEventListener("visibilitychange", () => {
      // back in the app: fetch what the other device did; leaving: send what this one did
      requestSync(document.visibilityState === "visible" ? 300 : 0);
    });
    setInterval(() => { if (document.visibilityState === "visible") requestSync(); }, 10 * 60 * 1000);
  } catch {
    started = true;
    setStatus("off");
  }
};

/** "Reset all data": clears this phone and, through resetAt, the iCloud copy and every other device — also on a
 *  phone with owner test data on it (her Dec 14 2026 note: the first reset there brought her days back from iCloud,
 *  only the second one cleared). `testDataOnly` is the other choice on such a phone, "Back to my days": this phone
 *  is cleared and the days in iCloud come back. */
export const resetEverywhere = (opts: { testDataOnly?: boolean } = {}) => {
  halted = true;
  if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
  const keepCloud = !!opts.testDataOnly && paused();
  // that someone had MeMap before Plus stays true after a reset (lib/plus.ts)
  const keep = PLUS_KEEP_KEYS.map((k) => [k, window.localStorage.getItem(k)] as const);
  window.localStorage.clear();
  for (const [k, v] of keep) if (v !== null) { try { window.localStorage.setItem(k, v); } catch { /* fine */ } }
  if (!keepCloud) { try { window.localStorage.setItem(RESET_KEY, String(Date.now())); } catch { /* fine */ } }
};

/** Owner tools put test data on this phone: it never goes to iCloud (and never deletes her real days there). */
export const pauseSyncForTestData = () => {
  try { store.setItem(PAUSED_KEY, "test-data"); } catch { /* fine */ }
  setStatus("paused");
};

/** For tests: run a round now and wait for it. */
export const syncNow = () => run();

export { LEDGER_KEY };
