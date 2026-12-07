// r195 (Dec 7 2026, her "Да, добавляй"): which Apple Ads advert brought an install, as in Atlas 1.1.2.
// The rules of src/lib/attribution.ts with a fake Apple: what is kept, when Apple is asked, how often, what is sent.
// The native half (MeMapAttributionPlugin) runs only on a phone; here the lookup is a fake.
// Run from marketing/tools:  MEMAP_URL=http://localhost:8087/ node aurora-tests/test-r195-ad-source.mjs
import { chromium } from "playwright-core";
const URL = process.env.MEMAP_URL ?? "http://localhost:8080/";
const b = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });
const errs = [], out = {}, fails = [];
const ok = (name, cond, info = "") => { out[name] = cond ? "ok" : `FAIL ${typeof info === "string" ? info : JSON.stringify(info)}`.slice(0, 700); if (!cond) fails.push(name); };

const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
const p = await ctx.newPage(); p.on("pageerror", (e) => errs.push(e.message));
await p.goto(URL); await p.waitForTimeout(1500);

const r = await p.evaluate(async () => {
  const m = await import("/src/lib/attribution.ts");
  const res = {};
  const noWait = async () => {};
  // Apple's answers, read as the app keeps them
  res.organic = m.interpret({ status: 200, attribution: false });
  res.ad = m.interpret({ status: 200, attribution: true, campaignId: 1234567890, adGroupId: 222, keywordId: 333 });
  res.adNoKeyword = m.interpret({ status: 200, attribution: true, campaignId: 5, adGroupId: 0, keywordId: -1 });
  res.notAnswer = [m.interpret({ status: 0 }), m.interpret({ status: 500 }), m.interpret({ status: 200 })];
  // one launch: 404 twice then an answer; 404 three times gives up; a throwing lookup gives null
  let n = 0;
  res.after404 = await m.askApple(async () => (++n < 3 ? { status: 404 } : { status: 200, attribution: false }), noWait);
  res.after404calls = n;
  let k = 0;
  res.all404 = await m.askApple(async () => { k++; return { status: 404 }; }, noWait);
  res.all404calls = k;
  res.thrown = await m.askApple(async () => { throw new Error("no plugin"); }, noWait);
  // the event's properties: never "source" (the "Where did you hear" answer)
  res.propsAd = m.adProps(res.ad);
  res.propsOrganic = m.adProps(res.organic);

  const day = 86_400_000, now = new Date("2026-12-07T10:00:00Z");
  const fresh = () => { localStorage.removeItem("memap_ad_source"); localStorage.removeItem("memap_ad_tries"); m.resetAdSourceForTests(); };
  const askAd = async () => ({ source: "apple_ads", campaignId: 7, keywordId: 9 });
  // not on an iPhone: never asks
  fresh(); localStorage.setItem("memap_first_open", new Date(now.getTime() - day).toISOString());
  let asked = 0;
  res.web = await m.resolveAdSource(async () => { asked++; return askAd(); }, () => false, () => now);
  res.webAsked = asked;
  // a new install: asks, keeps, reports once
  fresh(); asked = 0;
  res.first = await m.resolveAdSource(async () => { asked++; return askAd(); }, () => true, () => now);
  res.kept = m.savedAdSource();
  m.resetAdSourceForTests();
  res.second = await m.resolveAdSource(async () => { asked++; return askAd(); }, () => true, () => now);
  res.newAsked = asked;
  // an install older than a week: never asks
  fresh(); asked = 0; localStorage.setItem("memap_first_open", new Date(now.getTime() - 8 * day).toISOString());
  res.old = await m.resolveAdSource(async () => { asked++; return askAd(); }, () => true, () => now);
  res.oldAsked = asked;
  // no first-open mark: never asks
  fresh(); localStorage.removeItem("memap_first_open");
  res.noMark = await m.resolveAdSource(async () => { asked++; return askAd(); }, () => true, () => now);
  res.noMarkAsked = asked;
  // Apple never answers: five launches, then it stops asking
  fresh(); asked = 0; localStorage.setItem("memap_first_open", new Date(now.getTime() - day).toISOString());
  for (let i = 0; i < 8; i++) { m.resetAdSourceForTests(); await m.resolveAdSource(async () => { asked++; return null; }, () => true, () => now); }
  res.silentAsked = asked;
  res.silentKept = m.savedAdSource();
  // a broken saved value is not an answer
  fresh(); localStorage.setItem("memap_ad_source", "{oops");
  res.broken = m.savedAdSource();
  // two calls at once share one question
  fresh(); asked = 0;
  const [x, y] = await Promise.all([
    m.resolveAdSource(async () => { asked++; return askAd(); }, () => true, () => now),
    m.resolveAdSource(async () => { asked++; return askAd(); }, () => true, () => now),
  ]);
  res.sharedAsked = asked; res.sharedSame = JSON.stringify(x) === JSON.stringify(y);
  fresh();
  return res;
});

ok("organic answer", JSON.stringify(r.organic) === JSON.stringify({ source: "organic" }), r.organic);
ok("advert answer with its three ids", JSON.stringify(r.ad) === JSON.stringify({ source: "apple_ads", campaignId: 1234567890, adGroupId: 222, keywordId: 333 }), r.ad);
ok("bad ids are dropped", JSON.stringify(r.adNoKeyword) === JSON.stringify({ source: "apple_ads", campaignId: 5 }), r.adNoKeyword);
ok("no answer is not an answer", r.notAnswer.every((x) => x === null), r.notAnswer);
ok("404 is tried again (three tries)", r.after404?.source === "organic" && r.after404calls === 3, r);
ok("three 404s: gives up this launch", r.all404 === null && r.all404calls === 3, r);
ok("a failing lookup never throws", r.thrown === null);
ok("event props: ad_* names only", JSON.stringify(r.propsAd) === JSON.stringify({ ad_source: "apple_ads", ad_campaign_id: 1234567890, ad_group_id: 222, ad_keyword_id: 333 }) && !("source" in r.propsAd), r.propsAd);
ok("organic props", JSON.stringify(r.propsOrganic) === JSON.stringify({ ad_source: "organic" }), r.propsOrganic);
ok("not on an iPhone: Apple is not asked", r.web === null && r.webAsked === 0, r);
ok("a new install: asked once, kept, reported once", r.first?.source === "apple_ads" && r.kept?.campaignId === 7 && r.second === null && r.newAsked === 1, r);
ok("older than a week: not asked", r.old === null && r.oldAsked === 0, r);
ok("no first-open mark: not asked", r.noMark === null && r.noMarkAsked === 0, r);
ok("no answer: five launches, then stops", r.silentAsked === 5 && r.silentKept === null, r);
ok("a broken saved value is ignored", r.broken === null);
ok("two calls at once: one question", r.sharedAsked === 1 && r.sharedSame, r);

// the app itself on the web: no plugin, nothing asked, nothing kept, no errors
await p.reload(); await p.waitForTimeout(2500);
const after = await p.evaluate(() => ({ src: localStorage.getItem("memap_ad_source"), tries: localStorage.getItem("memap_ad_tries") }));
ok("web app: nothing asked or kept", after.src === null && after.tries === null, after);

await b.close();
console.log(JSON.stringify(out, null, 1));
console.log("fails", JSON.stringify(fails), "errs", JSON.stringify(errs));
process.exit(fails.length || errs.length ? 1 : 0);
