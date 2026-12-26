/**
 * The age signal (src/lib/ageSignal.ts): who sends statistics and crash reports, and who sends nothing.
 *   node scripts/check-age-signal.mjs
 * Runs the app's own analytics.ts, sentry.ts and ageSignal.ts with pretend Mixpanel, Sentry and iPhone sides: nothing
 * goes to the internet.
 */
import { build } from "esbuild";
import { fileURLToPath, pathToFileURL } from "node:url";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { mkdtempSync, rmSync } from "node:fs";

const src = fileURLToPath(new URL("../src/", import.meta.url));
const stubs = {
  "@capacitor/core": `export const Capacitor = { isNativePlatform: () => globalThis.T.platform !== "web", getPlatform: () => globalThis.T.platform };
    export const registerPlugin = (name) => new Proxy({}, { get: (_, m) => (...a) => globalThis.T.native(name, String(m), a) });`,
  "mixpanel-browser/dist/mixpanel-core.cjs.js": `const log = (n) => (...a) => { globalThis.T.log.push(["mixpanel." + n, a[0]]); };
    export default { init: log("init"), register: log("register"), track: log("track"), opt_out_tracking: log("opt_out"),
      has_opted_out_tracking: () => globalThis.T.optedOut, clear_opt_in_out_tracking: log("opt_clear"), people: { set: log("set"), unset: log("unset") } };`,
  "@sentry/capacitor": `const log = (n) => (...a) => { globalThis.T.log.push(["sentry." + n, String(a[0]?.message ?? a[0]?.release ?? a[0])]); return "id"; };
    export const init = log("init"), close = log("close"), captureException = log("exception"), captureMessage = log("message");`,
  "@sentry/react": `export const init = () => {};`,
};
const dir = mkdtempSync(join(tmpdir(), "memap-age-"));
const out = join(dir, "app.mjs");
await build({
  stdin: { contents: `export * from "@/lib/ageSignal"; export * from "@/lib/analytics"; export * from "@/lib/sentry";`, resolveDir: src, loader: "ts" },
  bundle: true, format: "esm", platform: "node", outfile: out, logLevel: "error",
  define: { "import.meta.env.DEV": "false", "process.env.NODE_ENV": '"production"' },
  banner: { js: `import { createRequire } from "node:module"; const require = createRequire(${JSON.stringify(import.meta.url)});` },
  plugins: [{ name: "stubs", setup(b) {
    b.onResolve({ filter: /.*/ }, (a) => (a.path in stubs ? { path: a.path, namespace: "stub" } : null));
    b.onLoad({ filter: /.*/, namespace: "stub" }, (a) => ({ contents: stubs[a.path], loader: "js" }));
    b.onResolve({ filter: /^@\// }, (a) => b.resolve("./" + a.path.slice(2), { resolveDir: src, kind: a.kind }));
  } }],
});

const tick = () => new Promise((r) => setTimeout(r, 0));
let failed = 0;
const check = (name, ok, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : " " + extra}`); if (!ok) failed += 1; };

/** One start of the app: what the iPhone knows, what Apple answers, on which platform. */
let n = 0;
const start = async ({ known, answer, platform = "ios", optedOut = false, askFirst = true, broken = false }) => {
  const store = new Map();
  globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
  let say = () => {};
  const answered = new Promise((r) => { say = () => r({ send: answer }); });
  const calls = [];
  globalThis.T = {
    platform, optedOut, log: [],
    native: (plugin, method) => {
      if (plugin !== "MeMapAge") return Promise.reject(new Error("no plugin"));
      calls.push(method);
      if (broken) return Promise.reject(new Error("not implemented"));
      return method === "known" ? Promise.resolve({ send: known }) : answered;
    },
  };
  const app = await import(`${pathToFileURL(out)}?${(n += 1)}`);
  const boot = () => { app.initSentry(); app.sendInstallHeartbeat(); app.initAnalytics(); };
  if (askFirst) { void app.askAge(); await tick(); boot(); } else { boot(); void app.askAge(); }
  app.track("app_opened", { a: 1 });
  app.setUserProperty("days", 3);
  app.captureError(new Error("early"));
  const log = globalThis.T.log;
  const names = () => log.map(([k, v]) => (k === "mixpanel.track" ? `track:${v}` : k));
  return { app, log, names, calls, say: async () => { say(); await tick(); await tick(); } };
};
const count = (s, x) => s.names().filter((y) => y === x).length;

{
  const s = await start({ known: "yes", answer: "yes" });
  check("known adult or older iPhone: everything starts at once", s.names()[0] === "sentry.init" && count(s, "track:app_opened") === 1 && count(s, "sentry.exception") === 1, s.names().join());
  await s.say();
  check("  the answer behind it changes nothing", count(s, "mixpanel.init") === 1 && count(s, "sentry.init") === 1 && !count(s, "mixpanel.opt_out"), s.names().join());
}
for (const askFirst of [true, false]) {
  const s = await start({ known: "wait", answer: "yes", askFirst });
  check(`first start (${askFirst ? "asked first" : "asked last"}): nothing goes out before the answer`, s.log.length === 0, s.names().join());
  await s.say();
  const a = s.names();
  check("  after a yes: what was held goes out, once and after the start", count(s, "track:app_opened") === 1 && count(s, "mixpanel.set") === 1 && count(s, "sentry.exception") === 1 && count(s, "sentry.message") === 1 && a.indexOf("mixpanel.init") < a.indexOf("track:app_opened") && a.indexOf("sentry.init") < a.indexOf("sentry.exception"), a.join());
}
{
  const s = await start({ known: "wait", answer: "no" });
  await s.say();
  s.app.track("later"); s.app.registerProps({ x: 1 }); s.app.setSource("friend"); s.app.captureError(new Error("later")); s.app.sendInstallHeartbeat();
  check("under 18 on the first start: nothing at all", s.log.length === 0 && s.app.sendsNothing(), s.names().join());
  check("  and the app's own choices are still kept on the phone", s.app.getSource() === "friend");
}
{
  const s = await start({ known: "no", answer: "no" });
  await s.say();
  s.app.track("later");
  check("under 18 on every later start: nothing at all", s.log.length === 0, s.names().join());
}
{
  const s = await start({ known: "no", answer: "yes", optedOut: true });
  check("turned 18: nothing before the answer", s.log.length === 0, s.names().join());
  await s.say();
  s.app.track("later");
  check("  after it statistics start again, without what came before", count(s, "mixpanel.opt_clear") === 1 && count(s, "track:later") === 1 && !count(s, "track:app_opened"), s.names().join());
}
{
  const s = await start({ known: "yes", answer: "no" });
  await s.say();
  const before = s.log.length;
  s.app.track("later"); s.app.registerProps({ x: 1 }); s.app.setUserProperty("x", 1); s.app.captureError(new Error("later"));
  check("a law began and Apple says under 18: stopped, nothing after", count(s, "mixpanel.opt_out") === 1 && count(s, "sentry.close") === 1 && s.log.length === before, s.names().join());
}
{
  const s = await start({ platform: "android" });
  check("Android: starts at once and asks nobody", count(s, "track:app_opened") === 1 && s.calls.length === 0, s.names().join());
}
{
  const s = await start({ platform: "web" });
  check("browser: no statistics, nobody asked", !count(s, "mixpanel.init") && !count(s, "sentry.init") && s.calls.length === 0, s.names().join());
}
{
  const s = await start({ broken: true });
  await tick();
  check("a build without the iPhone side: works as before", count(s, "track:app_opened") === 1, s.names().join());
}
{
  const s = await start({ known: "wait", answer: "yes" });
  for (let i = 0; i < 500; i += 1) s.app.track("many");
  await s.say();
  check("no answer for long: at most 200 things are held", count(s, "track:many") > 150 && count(s, "track:many") <= 200, String(count(s, "track:many")));
}
rmSync(dir, { recursive: true, force: true });
console.log(failed ? `\n${failed} failed` : "\nall passed");
process.exit(failed ? 1 : 0);
