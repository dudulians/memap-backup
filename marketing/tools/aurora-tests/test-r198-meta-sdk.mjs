// r198 (Dec 9 2026, her «я все-таки хочу код для меты»): the Meta (Facebook) SDK for counting
// installs from Meta ads. Nothing of it runs in a browser, so this checks the files that make it:
// the Codemagic patch (run here on today's Package.swift the same way), AppDelegate, Info.plist,
// the privacy policy and the App Privacy notes. The real proof is a TestFlight build: the IPA check
// in codemagic.yaml stops the upload if a Meta framework is missing or carries arm64e.
// Run from marketing/tools:  node aurora-tests/test-r198-meta-sdk.mjs
import { readFileSync } from "fs";
const R = new URL("../../../", import.meta.url);
const read = (f) => readFileSync(new URL(f, R), "utf8").replace(/\r/g, "");
const out = {}, fails = [];
const ok = (name, cond, info = "") => { out[name] = cond ? "ok" : `FAIL ${info}`.slice(0, 500); if (!cond) fails.push(name); };

// ---- Codemagic: the package goes in after `cap sync`, pinned, and the patch really works ----
const cm = read("codemagic.yaml");
const sync = cm.slice(cm.indexOf("- name: Capacitor sync iOS"), cm.indexOf("- name: Set up code signing"));
ok("codemagic: Meta SDK added in the sync step, after cap sync", sync.indexOf("npx cap sync ios") >= 0 && sync.indexOf("facebook-ios-sdk") > sync.indexOf("npx cap sync ios"));
ok("codemagic: pinned to 18.0.3 (no arm64e slice)", /facebook-ios-sdk\.git", exact: "18\.0\.3"/.test(sync));
ok("codemagic: the build stops if the patch did not apply", /Meta SDK not added to Package\.swift"; cat "\$PKG"; exit 1/.test(sync));
{ // a line break inside the Python once broke the YAML block: every line must keep the block's indent
  const s0 = sync.indexOf("<<'PY'"), lines = sync.slice(s0, sync.indexOf("\n          PY\n", s0)).split("\n").slice(1);
  ok("codemagic: the Python block keeps its indent on every line", lines.length > 5 && lines.every((l) => l.startsWith("          ")), lines.find((l) => !l.startsWith("          ")));
}
// run the same steps on today's Package.swift
const py = sync.slice(sync.indexOf("<<'PY'"));
const val = (name) => { const m = py.match(new RegExp(`\\n\\s*${name} = '([^']+)'`)); return m && m[1]; };
const dep = val("dep"), prod = val("prod"), a = val("a"), b = val("b");
let d = read("ios/App/CapApp-SPM/Package.swift");
ok("codemagic: the anchors exist in Package.swift", dep && prod && d.includes(a) && d.includes(b), JSON.stringify({ dep, prod, a: !!a && d.includes(a), b: !!b && d.includes(b) }));
if (a && b && d.includes(a) && d.includes(b)) {
  let i = d.indexOf(a), j = d.indexOf("\n", i); d = d.slice(0, j).replace(/,+$/, "") + ",\n        " + dep + "," + d.slice(j);
  i = d.indexOf(b) + b.length; d = d.slice(0, i) + ",\n                " + prod + d.slice(i);
  const deps = d.slice(d.indexOf("dependencies: ["), d.indexOf("],", d.indexOf("dependencies: [")));
  ok("patched Package.swift: every dependency line ends with a comma but the last", deps.split("\n").filter((l) => l.trim().startsWith(".package")).slice(0, -1).every((l) => l.trim().endsWith(",")), deps);
  const tdeps = d.slice(d.indexOf("dependencies: [", d.indexOf(".target(")), d.indexOf("]", d.indexOf("dependencies: [", d.indexOf(".target("))));
  ok("patched Package.swift: FacebookCore is a target dependency, commas right", tdeps.includes(prod) && tdeps.split("\n").filter((l) => l.trim().startsWith(".product")).slice(0, -1).every((l) => l.trim().endsWith(",")), tdeps);
}
const ipa = cm.slice(cm.indexOf("- name: Check the app carries iCloud"), cm.indexOf("artifacts:"));
ok("codemagic: the IPA check refuses arm64e and a missing Meta framework", /arm64e/.test(ipa) && /not inside the app: not uploading/.test(ipa) && /FBSDKCoreKit FBSDKCoreKit_Basics FBAEMKit/.test(ipa));

// ---- AppDelegate ----
const ad = read("ios/App/App/AppDelegate.swift");
ok("AppDelegate: imports FacebookCore", /\nimport FacebookCore\n/.test(ad));
ok("AppDelegate: starts Meta on launch", /didFinishLaunchingWithOptions[^{]*\{\s*MeMapMeta\.start\(application, launchOptions\)/.test(ad));
ok("AppDelegate: no advertising id", /isAdvertiserIDCollectionEnabled = false/.test(ad));
ok("AppDelegate: stays off without a real client token", /hasPrefix\("FILL"\)/.test(ad) && /else \{ return \}/.test(ad));
ok("AppDelegate: no custom Meta events and no tracking window", !/AppEvents\.shared\.logEvent|ATTrackingManager|requestTrackingAuthorization/.test(ad));

// ---- Info.plist ----
const pl = read("ios/App/App/Info.plist");
const key = (k) => { const m = pl.match(new RegExp(`<key>${k}</key>\\s*<(string>([^<]*)</string|true/|false/)>`)); return m ? (m[2] ?? m[1]) : undefined; };
ok("Info.plist: Meta app id", key("FacebookAppID") === "1712818300634698", key("FacebookAppID"));
ok("Info.plist: client token key present", typeof key("FacebookClientToken") === "string", key("FacebookClientToken"));
out["Info.plist: client token filled in"] = (key("FacebookClientToken") || "").startsWith("FILL") ? "not yet (the SDK stays off until it is)" : "yes";
ok("Info.plist: auto events on (install + open)", key("FacebookAutoLogAppEventsEnabled") === "true/");
ok("Info.plist: advertising id off", key("FacebookAdvertiserIDCollectionEnabled") === "false/");
ok("Info.plist: no screen titles", key("FBSDKAutoLogMetaDataEnabled") === "false/");
ok("Info.plist: no screen layouts", key("FBSDKAutoLogProductImprovementEnabled") === "false/");
ok("Info.plist: no tracking-window text (no ATT)", !/NSUserTrackingUsageDescription/.test(pl));

// ---- privacy policy and App Privacy notes ----
const pp = read("docs/PRIVACY_POLICY.html");
ok("policy EN: Meta line", /Meta \(Facebook and Instagram\) ads:/.test(pp) && /never asks to track you/.test(pp));
ok("policy RU: Meta line", /Реклама в Meta \(Facebook и Instagram\):/.test(pp));
ok("policy: no promise of 'no sharing' left", !/No ads, no selling, no sharing|No selling or sharing of your data|Не продаём и не передаём ваши данные|никому не передаём/.test(pp));
ok("policy: dated Dec 9 in both languages", /Last updated: December 9, 2026/.test(pp) && /9 декабря 2026/.test(pp));
const lb = read("marketing/legal/app-store-privacy-label-2026-11.md");
ok("App Privacy notes: Meta section", /## Meta SDK/.test(lb) && /Third-Party Advertising/.test(lb));

console.log(JSON.stringify(out, null, 1));
console.log("fails", JSON.stringify(fails));
process.exit(fails.length ? 1 : 0);
