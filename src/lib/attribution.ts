/**
 * Which Apple Ads advert, if any, brought this install (Dec 7 2026, her "Да, добавляй": the piece Atlas 1.1.2 has).
 *
 * HOW. Apple's AdServices gives the app a short-lived token that says nothing on its own. The app posts it to Apple,
 * and Apple answers either "not from an advert" or with the ids of the campaign, ad group and keyword that were
 * tapped. Both halves run natively (MeMapAttributionPlugin in ios/App/App/AppDelegate.swift), because Apple's
 * endpoint is not one a WebView may call. No SDK, no advertising identifier, no prompt: Apple gives this without App
 * Tracking Transparency, and the app never links that framework.
 *
 * WHAT IS KEPT. Only "apple_ads" or "organic" and the three ids, which name an advert everyone who tapped it shares.
 * Apple's org id, ad id, country and conversion type are dropped on the native side.
 *
 * WHEN. Only on an iPhone, only in the install's first week (memap_first_open), at most five launches: Apple's answer
 * can be slow to appear, and an install that never gets one stays unknown rather than asking forever. Once answered,
 * the answer is kept on this phone (never in iCloud) and every later event carries it (analytics.ts).
 */
import { Capacitor, registerPlugin } from "@capacitor/core";

/** What the native lookup reports. `status` is Apple's HTTP status, 0 for none. */
export interface Lookup {
  status: number;
  attribution?: boolean;
  campaignId?: number;
  adGroupId?: number;
  keywordId?: number;
}

export interface AdSource {
  source: "apple_ads" | "organic";
  campaignId?: number;
  adGroupId?: number;
  keywordId?: number;
}

const Native = registerPlugin<{ lookup(): Promise<Lookup> }>("MeMapAttribution");

const KEY = "memap_ad_source";
const TRIES_KEY = "memap_ad_tries";
const MAX_TRIES = 5;
const MAX_AGE_DAYS = 7;
/** Apple's own advice: a fresh install may get 404 for a few seconds. */
const RETRIES = 3;
const RETRY_GAP_MS = 5_000;

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** A usable id, or nothing. */
const id = (value: unknown): number | undefined =>
  typeof value === "number" && Number.isSafeInteger(value) && value > 0 ? value : undefined;

/** Apple's answer as the app keeps it; null when it is not an answer. */
export function interpret(lookup: Lookup): AdSource | null {
  if (lookup.status !== 200) return null;
  if (lookup.attribution === false) return { source: "organic" };
  if (lookup.attribution !== true) return null;
  const a: AdSource = { source: "apple_ads" };
  const c = id(lookup.campaignId), g = id(lookup.adGroupId), k = id(lookup.keywordId);
  if (c) a.campaignId = c;
  if (g) a.adGroupId = g;
  if (k) a.keywordId = k;
  return a;
}

/** One launch's worth of asking: up to three tries, five seconds apart. Never throws. */
export async function askApple(
  lookup: () => Promise<Lookup> = () => Native.lookup(),
  wait: (ms: number) => Promise<void> = sleep,
): Promise<AdSource | null> {
  for (let attempt = 0; attempt < RETRIES; attempt += 1) {
    if (attempt > 0) await wait(RETRY_GAP_MS);
    let answer: Lookup;
    try { answer = await lookup(); } catch { return null; }
    if (answer.status === 404) continue;
    return interpret(answer);
  }
  return null;
}

/** The answer kept on this phone, if Apple has given one. */
export function savedAdSource(): AdSource | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const a = JSON.parse(raw) as AdSource;
    return a && (a.source === "apple_ads" || a.source === "organic") ? a : null;
  } catch { return null; }
}

/** What goes on the install_source event and on every later one. Never "source": that is the "Where did you hear
 *  about MeMap?" answer. */
export function adProps(a: AdSource): Record<string, string | number> {
  return {
    ad_source: a.source,
    ...(a.campaignId ? { ad_campaign_id: a.campaignId } : {}),
    ...(a.adGroupId ? { ad_group_id: a.adGroupId } : {}),
    ...(a.keywordId ? { ad_keyword_id: a.keywordId } : {}),
  };
}

const onIphone = () => Capacitor.isNativePlatform() && Capacitor.getPlatform() === "ios";

let inFlight: Promise<AdSource | null> | null = null;

/**
 * Asks Apple if this install still needs asking, and keeps the answer. Resolves to the answer only when it is new
 * (the caller reports it once); null when there is nothing new to say. Never throws.
 */
export function resolveAdSource(
  ask: () => Promise<AdSource | null> = () => askApple(),
  native: () => boolean = onIphone,
  now: () => Date = () => new Date(),
): Promise<AdSource | null> {
  if (inFlight) return inFlight;
  inFlight = (async () => {
    try {
      if (!native() || savedAdSource()) return null;
      const first = Date.parse(localStorage.getItem("memap_first_open") ?? "");
      if (!Number.isFinite(first) || now().getTime() - first > MAX_AGE_DAYS * 86_400_000) return null;
      const tries = Number(localStorage.getItem(TRIES_KEY) ?? "0") || 0;
      if (tries >= MAX_TRIES) return null;
      localStorage.setItem(TRIES_KEY, String(tries + 1));
      const answer = await ask();
      if (!answer) return null;
      localStorage.setItem(KEY, JSON.stringify(answer));
      return answer;
    } catch { return null; }
  })();
  return inFlight;
}

/** Test seam. */
export function resetAdSourceForTests(): void { inFlight = null; }
