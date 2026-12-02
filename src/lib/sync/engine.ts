// iCloud sync, the merge (her decision, Dec 2 2026: like other iPhone apps, through her own iCloud, nothing to sign in).
//
// No React, no app modules: it runs before the app starts (a new phone is restored before the first screen) and in
// tests. It works on a small Store (localStorage in the app).
//
// How two devices agree, record by record (keys.ts says which keys and how):
//   - The LEDGER (memap_sync_ledger, this device only) remembers, for every record of every synced key, a hash of
//     its content and WHEN this device last saw it change. So no screen has to stamp anything: whatever code writes
//     localStorage, the next look ("observe") notices what changed, what is new and what disappeared.
//   - A record that disappeared becomes a TOMBSTONE (id + when): a deleted answer or note never comes back from
//     another device that still has the old copy.
//   - The iCloud copy (one JSON document) holds every record with its time, and the tombstones. Merging = for each
//     record, the newest of: this device's copy, the cloud's copy, a tombstone here, a tombstone there.
//   - Records that were already on a device when sync first started there have time 1 ("from before"): any real
//     edit made after sync began wins over them; between two "from before" copies the choice is fixed, so every
//     device picks the same one.
//   - Never lost because the cloud is empty: an empty or missing cloud copy has no tombstones, so it deletes nothing.
//     A list that suddenly became empty here (it had records a moment ago) is not taken as "she deleted everything":
//     its records stay alive and come back from the cloud.
//   - "Reset all data" is the one way to clear everywhere: it sets resetAt, and every record older than it goes.

import { SYNC_KEYS, RESTORE_ONLY_KEYS, type SyncKey } from "./keys";

export interface Store {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** [id, time, content] — content is the record's JSON (list/map), "1" (set) or the raw stored string (value) */
export type DocItem = [string, number, string];
export interface DocKey { i: DocItem[]; d: [string, number][] }
export interface CloudDoc {
  v: 1;
  app: "memap";
  savedAt: number;
  device: string;
  resetAt?: number;
  keys: Record<string, DocKey>;
  /** RESTORE_ONLY_KEYS from the device that saved last: only for restoring an empty phone */
  ui?: Record<string, string>;
}

interface KeyLedger { h: Record<string, [string, number]>; d: Record<string, number> }
export interface Ledger {
  v: 1;
  device: string;
  /** when sync first looked at this device */
  born: number;
  keys: Record<string, KeyLedger>;
  resetAt?: number;
  /** the iCloud account this device last synced with (CloudKit user record name) */
  account?: string;
  lastSync?: number;
}

export const LEDGER_KEY = "memap_sync_ledger";
export const RESET_KEY = "memap_sync_reset";
const LEGACY = 1;
const SINGLE = "=";
const TOMBSTONE_DAYS = 730;
/** a list or map that was this big and is now empty is held, not deleted */
const HOLD_EMPTY_AT = 3;

// ---------- small helpers ----------

/** cyrb53: a fast 53-bit string hash */
export const hash = (s: string): string => {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
};

const newDeviceId = () => `d${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

export const loadLedger = (store: Store, now = Date.now()): Ledger => {
  try {
    const l = JSON.parse(store.getItem(LEDGER_KEY) || "null");
    if (l && l.v === 1 && l.keys && typeof l.device === "string") return l as Ledger;
  } catch { /* a broken ledger starts again: everything here counts as "from before", nothing is deleted */ }
  return { v: 1, device: newDeviceId(), born: now, keys: {} };
};

export const saveLedger = (store: Store, l: Ledger) => store.setItem(LEDGER_KEY, JSON.stringify(l));

/** A stored value as records: id → content. null = it can't be read (left alone, not synced this time). */
export const readItems = (def: SyncKey, raw: string | null): Map<string, string> | null => {
  const out = new Map<string, string>();
  if (def.kind === "value" || def.kind === "earliest") {
    if (raw !== null) out.set(SINGLE, raw);
    return out;
  }
  if (raw === null || raw === "") return out;
  let v: unknown;
  try { v = JSON.parse(raw); } catch { return null; }
  if (v === null) return out;
  if (def.kind === "map") {
    if (typeof v !== "object" || Array.isArray(v)) return null;
    for (const [k, x] of Object.entries(v as Record<string, unknown>)) if (x !== undefined) out.set(k, JSON.stringify(x));
    return out;
  }
  if (!Array.isArray(v)) return null;
  if (def.kind === "set") {
    for (const x of v) out.set(typeof x === "string" ? x : JSON.stringify(x), "1");
    return out;
  }
  for (const x of v) {
    const j = JSON.stringify(x);
    let id = "";
    try { id = def.id ? def.id(x as Record<string, unknown>) : ""; } catch { id = ""; }
    if (!id) id = `#${hash(j)}`;
    if (!out.has(id)) out.set(id, j); // one answer per question per day: the first one, the one the app shows
  }
  return out;
};

const writeItems = (def: SyncKey, items: [string, string][]): string | null => {
  switch (def.kind) {
    case "value": case "earliest": return items.length ? items[0][1] : null;
    case "map": return `{${items.map(([k, j]) => `${JSON.stringify(k)}:${j}`).join(",")}}`;
    case "set": return JSON.stringify(items.map(([k]) => k));
    default: return `[${items.map(([, j]) => j).join(",")}]`;
  }
};

// ---------- observe: what changed on this device ----------

/** Looks at one key (or all) and stamps what changed since the last look with `at`. */
export const observe = (store: Store, ledger: Ledger, at = Date.now(), only?: string): void => {
  for (const def of SYNC_KEYS) {
    if (only && def.key !== only) continue;
    const cur = readItems(def, store.getItem(def.key));
    if (!cur) continue;
    const first = !ledger.keys[def.key];
    const L = ledger.keys[def.key] ?? (ledger.keys[def.key] = { h: {}, d: {} });
    for (const [id, j] of cur) {
      const hs = hash(j);
      const prev = L.h[id];
      if (!prev || prev[0] !== hs) { L.h[id] = [hs, first ? LEGACY : at]; delete L.d[id]; }
    }
    const gone = Object.keys(L.h).filter((id) => !cur.has(id));
    if (!gone.length) continue;
    // a whole list or map emptied at once: held (stays alive, comes back from the cloud), never spread as deletions
    if ((def.kind === "list" || def.kind === "map") && cur.size === 0 && gone.length >= HOLD_EMPTY_AT) continue;
    for (const id of gone) {
      delete L.h[id];
      if (def.kind !== "set" && def.kind !== "earliest") L.d[id] = at;
    }
  }
};

// ---------- merge ----------

export interface MergeResult {
  doc: CloudDoc;
  /** keys whose local value was rewritten from the cloud */
  changedKeys: string[];
  /** the cloud copy needs saving */
  changedDoc: boolean;
  /** records the cloud brought that this device did not have (for the "your days are back" line) */
  received: number;
}

type Pick = { at: number; j: string | null };
const better = (a: Pick, b: Pick | null): boolean => {
  if (!b) return true;
  if (a.at !== b.at) return a.at > b.at;
  if (a.j === null || b.j === null) return a.j === null && b.j !== null; // a deletion wins a tie
  return a.j > b.j; // the same choice on every device
};

/** Merges this device (store + ledger, after observe) with the cloud copy; writes the result here and returns the
 *  document to save. `write` is how the local value is replaced (the app passes one that its own save-watcher ignores). */
export const merge = (
  store: Store,
  ledger: Ledger,
  remote: CloudDoc | null,
  now = Date.now(),
  write: (key: string, value: string | null) => void = (k, v) => (v === null ? store.removeItem(k) : store.setItem(k, v)),
): MergeResult => {
  const reset = Math.max(ledger.resetAt ?? 0, remote?.resetAt ?? 0);
  const pruneBefore = now - TOMBSTONE_DAYS * 864e5;
  const keys: Record<string, DocKey> = {};
  const changedKeys: string[] = [];
  let received = 0;

  for (const def of SYNC_KEYS) {
    const R = remote?.keys?.[def.key];
    const raw = store.getItem(def.key);
    const cur = readItems(def, raw);
    if (!cur) { if (R) keys[def.key] = R; continue; } // unreadable here: the cloud's copy is kept as it was
    const L = ledger.keys[def.key] ?? (ledger.keys[def.key] = { h: {}, d: {} });
    // "from before" records of a device that joined after a reset are its own, not the reset's
    const localAt = (id: string) => {
      const at = L.h[id]?.[1] ?? now;
      return at === LEGACY && reset && ledger.born >= reset ? ledger.born : at;
    };
    const rItems = new Map<string, Pick>();
    for (const [id, at, j] of R?.i ?? []) if (typeof id === "string" && typeof j === "string") rItems.set(id, { at: +at || 0, j });
    const rDead = new Map<string, number>();
    for (const [id, at] of R?.d ?? []) rDead.set(id, +at || 0);

    const ids: string[] = [...cur.keys()];
    for (const id of rItems.keys()) if (!cur.has(id)) ids.push(id);
    const seen = new Set(ids);
    for (const id of [...Object.keys(L.d), ...rDead.keys()]) if (!seen.has(id)) { seen.add(id); ids.push(id); }

    const items: [string, Pick][] = [];
    const dead: [string, number][] = [];

    if (def.kind === "earliest") {
      const vals: Pick[] = [];
      if (cur.has(SINGLE)) vals.push({ at: localAt(SINGLE), j: cur.get(SINGLE)! });
      const r = rItems.get(SINGLE);
      if (r) vals.push(r);
      const alive = vals.filter((p) => !reset || p.at >= reset);
      alive.sort((a, b) => (a.j! < b.j! ? -1 : a.j! > b.j! ? 1 : a.at - b.at));
      if (alive.length) items.push([SINGLE, alive[0]]);
    } else {
      for (const id of ids) {
        let best: Pick | null = null;
        const consider = (p: Pick | null) => { if (p && (!reset || p.at >= reset) && better(p, best)) best = p; };
        if (cur.has(id)) consider({ at: localAt(id), j: cur.get(id)! });
        consider(rItems.get(id) ?? null);
        if (def.kind !== "set") {
          if (L.d[id] != null) consider({ at: L.d[id], j: null });
          if (rDead.has(id)) consider({ at: rDead.get(id)!, j: null });
        }
        if (!best) continue;
        const b: Pick = best;
        if (b.j === null) { if (b.at >= pruneBefore) dead.push([id, b.at]); }
        else items.push([id, b]);
      }
    }

    // this device: rewrite only when the content differs
    const differs = items.length !== cur.size || items.some(([id, p]) => cur.get(id) !== p.j);
    if (differs) {
      for (const [id] of items) if (!cur.has(id)) received++;
      const next = writeItems(def, items.map(([id, p]) => [id, p.j!]));
      if (next === null) { if (raw !== null) write(def.key, null); }
      else if (!(raw === null && items.length === 0)) write(def.key, next);
      changedKeys.push(def.key);
    }
    L.h = Object.fromEntries(items.map(([id, p]) => [id, [hash(p.j!), p.at]]));
    L.d = Object.fromEntries(dead);
    if (items.length || dead.length || R) keys[def.key] = { i: items.map(([id, p]) => [id, p.at, p.j!]), d: dead };
  }
  // keys a newer MeMap syncs and this one doesn't know: carried along untouched
  for (const [k, v] of Object.entries(remote?.keys ?? {})) if (!(k in keys) && !SYNC_KEYS.some((d) => d.key === k)) keys[k] = v;

  const ui: Record<string, string> = { ...(remote?.ui ?? {}) };
  for (const k of RESTORE_ONLY_KEYS) { const v = store.getItem(k); if (v !== null) ui[k] = v; }

  const doc: CloudDoc = { v: 1, app: "memap", savedAt: now, device: ledger.device, keys, ui };
  if (reset) doc.resetAt = reset;
  ledger.resetAt = reset || undefined;
  const same = !!remote && (remote.resetAt ?? 0) === (reset || 0) && JSON.stringify(remote.keys) === JSON.stringify(keys);
  const empty = !Object.values(keys).some((k) => k.i.length || k.d.length) && !reset;
  return { doc, changedKeys, changedDoc: !same && !(empty && !remote), received };
};

/** An empty phone: no questions, no answers, no first door. */
export const isEmptyDevice = (store: Store): boolean => {
  const n = (k: string) => { try { const v = JSON.parse(store.getItem(k) || "[]"); return Array.isArray(v) ? v.length : 1; } catch { return 1; } };
  return n("memap_trackers") === 0 && n("memap_entries") === 0 && !store.getItem("memap_door");
};

/** After restoring an empty phone: the tours and glows the other device had already shown. */
export const applyRestoreOnly = (store: Store, doc: CloudDoc | null) => {
  for (const [k, v] of Object.entries(doc?.ui ?? {})) {
    if (RESTORE_ONLY_KEYS.includes(k) && store.getItem(k) === null && typeof v === "string") store.setItem(k, v);
  }
};

export const parseDoc = (text: string): CloudDoc | "unreadable" | "newer" => {
  try {
    const d = JSON.parse(text);
    if (!d || d.app !== "memap" || typeof d.keys !== "object") return "unreadable";
    if (d.v !== 1) return "newer";
    return d as CloudDoc;
  } catch {
    return "unreadable";
  }
};
