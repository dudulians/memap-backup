// iCloud sync, the cloud side: the native ICloudSync plugin (ios/App/App/AppDelegate.swift, CloudKit private
// database of her own iCloud account, container iCloud.com.uliana.memap) or, in tests, a fake with the same promise.
//
// The promise (same in Swift and in the fake):
//   status() → { state: "available" | "noAccount" | "restricted" | "unavailable" | "unknown", account?, error? }
//   load()   → { exists: false } | { exists: true, data: string } | { exists: true, unreadable: true }
//   save({ data }) → { ok: true } | { ok: false, conflict: true }
//     save only after a load in the same round: it replaces exactly the copy that load returned; if another device
//     saved in between, it answers conflict and nothing is written (then: load again, merge again, save again).
import { Capacitor, registerPlugin } from "@capacitor/core";

export type CloudState = "available" | "noAccount" | "restricted" | "unavailable" | "unknown";
export interface CloudBackend {
  status(): Promise<{ state: CloudState; account?: string; error?: string }>;
  load(): Promise<{ exists: boolean; data?: string; unreadable?: boolean }>;
  save(o: { data: string }): Promise<{ ok: boolean; conflict?: boolean }>;
}

const ICloudSync = registerPlugin<CloudBackend>("ICloudSync");

/** What a test page puts on window before the app starts (aurora-tests/test-icloud-sync.mjs): one shared cloud for
 *  several browser "devices". `put` must refuse when `tag` is not the stored copy's tag. */
export interface FakeCloudHooks {
  status(): Promise<{ state: CloudState; account?: string }>;
  get(): Promise<{ data: string; tag: string } | null>;
  put(data: string, tag: string | null): Promise<{ ok: boolean; tag?: string }>;
}

/** The fake keeps the tag of what it last loaded, like the Swift side keeps the CKRecord. */
export const fakeBackend = (hooks: FakeCloudHooks): CloudBackend => {
  let tag: string | null = null;
  return {
    status: () => hooks.status(),
    load: async () => {
      const r = await hooks.get();
      tag = r?.tag ?? null;
      return r ? { exists: true, data: r.data } : { exists: false };
    },
    save: async ({ data }) => {
      const r = await hooks.put(data, tag);
      if (!r.ok) return { ok: false, conflict: true };
      tag = r.tag ?? null;
      return { ok: true };
    },
  };
};

/** In-memory cloud for quick checks (one process, several fakeBackend()s on it). */
export const memoryCloud = (): FakeCloudHooks & { state: CloudState; offline: boolean; raw: () => string | null } => {
  let cur: { data: string; tag: string } | null = null;
  let n = 0;
  const self = {
    state: "available" as CloudState,
    offline: false,
    raw: () => cur?.data ?? null,
    status: async () => ({ state: self.state, account: "acct-1" }),
    get: async () => { if (self.offline) throw new Error("network"); return cur ? { ...cur } : null; },
    put: async (data: string, tag: string | null) => {
      if (self.offline) throw new Error("network");
      if ((cur?.tag ?? null) !== tag) return { ok: false };
      cur = { data, tag: `t${++n}` };
      return { ok: true, tag: cur.tag };
    },
  };
  return self;
};

/** The backend this run uses: the iPhone's CloudKit, a test fake, or none (web, Android: the app works as before). */
export const pickBackend = (): CloudBackend | null => {
  const w = typeof window !== "undefined" ? (window as unknown as { __memapFakeCloud?: FakeCloudHooks }) : undefined;
  if (w?.__memapFakeCloud) return fakeBackend(w.__memapFakeCloud);
  try {
    if (Capacitor.getPlatform() === "ios" && Capacitor.isPluginAvailable("ICloudSync")) return ICloudSync;
  } catch { /* no Capacitor: web */ }
  return null;
};
