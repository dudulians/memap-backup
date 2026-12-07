// Before / after boards for the text-size scale (Dec 7 2026). Uses the pictures of
// test-r196-type-scale.mjs run on the old code ("was") and the new code ("now") with the same person.
// Run from marketing/tools:  node aurora-tests/make-r196-boards.mjs [lang]
import { chromium } from "playwright-core";
import fs from "fs";
import path from "path";
const lang = process.argv[2] || "en";
const W = path.resolve("./aurora-tests/work");
const OUT = path.join(W, `r196-boards-${lang}`); fs.mkdirSync(OUT, { recursive: true });
const font = (f) => "data:font/woff2;base64," + fs.readFileSync(path.resolve(`../../src/assets/fonts/${f}`)).toString("base64");
const img = (v, file) => "data:image/png;base64," + fs.readFileSync(path.join(W, `r196-${v}-${lang}`, file)).toString("base64");
const rep = (v) => JSON.parse(fs.readFileSync(path.join(W, `r196-${v}-${lang}`, "report.json"), "utf8")).report;
const was = rep("was"), now = rep("now");
const sizesOf = (r, keys) => [...new Set(keys.flatMap((k) => Object.keys(r[k]?.sizes || {}).map(Number)))].sort((a, b) => a - b);
const shotOf = (r, k) => r[k].shot;
// every size seen on all the walked screens of the old code, for the first board
const wasAll = [...new Set(Object.values(was).flatMap((s) => Object.keys(s.sizes || {}).map(Number)))].sort((a, b) => a - b);

const boards = [
  { id: "1-question", title: "Question card", keys: ["start-2-q2", "start-2-q3"],
    before: "A long question got smaller letters than a short one", after: "Every question the same size. A long one takes one more line" },
  { id: "2-week", title: "Your week", keys: ["start-1"],
    before: "The first row was bigger than the rows under it", after: "All rows one size. Day letters bigger" },
  { id: "3-links", title: "Links", keys: ["links"],
    before: "The strongest link was bigger than the others", after: "All links one size" },
  { id: "4-when", title: "When to act", keys: ["when-to-act"],
    before: "Six sizes in one card", after: "The same four as everywhere" },
  { id: "5-island", title: "An island", keys: ["island"],
    before: "Eleven sizes on one screen", after: "Three" },
  { id: "6-link-open", title: "An open link", keys: ["link-open"],
    before: "Eleven sizes, the smallest 11.5 px", after: "Three, the smallest 14 px" },
];

const css = `
@font-face { font-family: Manrope; font-weight: 200 800; src: url(${font("manrope-latin-wght-normal.woff2")}) format("woff2"); }
@font-face { font-family: Manrope; font-weight: 200 800; src: url(${font("manrope-cyrillic-wght-normal.woff2")}) format("woff2"); unicode-range: U+0400-04FF; }
* { box-sizing: border-box; }
body { margin: 0; background: #EEF1F7; font-family: Manrope, system-ui, sans-serif; color: #3A3F4E; }
.wrap { padding: 44px 48px 48px; width: max-content; }
h1 { margin: 0 0 30px; font-size: 44px; font-weight: 800; letter-spacing: -0.01em; }
.cols { display: flex; gap: 48px; align-items: flex-start; }
.col h2 { margin: 0 0 16px; font-size: 26px; font-weight: 800; }
.col.before h2 { color: #9AA0B2; } .col.after h2 { color: #2E9A8A; }
.phones { display: flex; gap: 18px; }
.phones img { width: 330px; display: block; border-radius: 30px; box-shadow: 0 18px 40px -22px rgba(20, 40, 90, .55); }
.count { margin-top: 20px; font-size: 30px; font-weight: 800; }
.col.after .count { color: #2E9A8A; }
.list { margin-top: 4px; font-size: 18px; font-weight: 600; color: #6B7184; }
.line { margin-top: 14px; max-width: 680px; font-size: 22px; font-weight: 700; line-height: 1.3; }
`;
const page = (b) => {
  const sw = sizesOf(was, b.keys), sn = sizesOf(now, b.keys);
  const col = (side, r, sizes, line) => `<div class="col ${side}"><h2>${side === "before" ? "Before" : "After"}</h2>
    <div class="phones">${b.keys.map((k) => `<img src="${img(side === "before" ? "was" : "now", shotOf(r, k))}">`).join("")}</div>
    <div class="count">${sizes.length} sizes</div><div class="list">${sizes.join(" · ")} px</div>
    <div class="line">${line}</div></div>`;
  return `<!doctype html><html><head><meta charset="utf-8"><style>${css}</style></head><body><div class="wrap">
    <h1>${b.title}</h1><div class="cols">${col("before", was, sw, b.before)}${col("after", now, sn, b.after)}</div></div></body></html>`;
};
// the scale itself, first
const scale = `<!doctype html><html><head><meta charset="utf-8"><style>${css}
.row { display: flex; align-items: baseline; gap: 28px; padding: 22px 0; border-bottom: 1px solid rgba(58, 63, 78, .1); }
.row:last-child { border-bottom: 0; }
.px { width: 90px; flex: none; font-size: 22px; font-weight: 800; color: #2E9A8A; }
.what { width: 330px; flex: none; font-size: 20px; font-weight: 600; color: #6B7184; }
.card { background: #fff; border-radius: 28px; padding: 14px 34px; box-shadow: 0 18px 40px -26px rgba(20, 40, 90, .45); width: 1500px; }
.sub { margin: -18px 0 28px; font-size: 22px; font-weight: 600; color: #6B7184; }
</style></head><body><div class="wrap">
<h1>Four text sizes for the whole app</h1>
<p class="sub">Before: ${wasAll.length} different sizes, from ${wasAll[0]} to ${wasAll[wasAll.length - 1]} px. Now: these four (drawn twice as large here)</p>
<div class="card">
 <div class="row"><span class="px">28</span><span class="what">Name of a screen, the question</span><span style="font-size:56px;font-weight:700">Was it a happy day?</span></div>
 <div class="row"><span class="px">22</span><span class="what">The one main sentence of a card</span><span style="font-size:44px;font-weight:700">Cook at home</span></div>
 <div class="row"><span class="px">17</span><span class="what">Rows, buttons, chips, sentences</span><span style="font-size:34px;font-weight:600">You often don't cook at home</span></div>
 <div class="row"><span class="px">14</span><span class="what">Counts, dates, small labels</span><span style="font-size:28px;font-weight:600;color:#6B7184">21 of the last 30 days</span></div>
</div>
<p class="line" style="max-width:1500px">Rows of one list are always the same size. A long label takes another line, it never gets smaller</p>
</div></body></html>`;

const b = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });
const p = await b.newPage({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 1 });
const render = async (html, file) => { await p.setContent(html); await p.waitForTimeout(300); await p.locator(".wrap").screenshot({ path: path.join(OUT, file) }); };
await render(scale, "0-scale.png");
for (const bd of boards) await render(page(bd), `${bd.id}.png`);
await b.close();
console.log("boards in", OUT, fs.readdirSync(OUT).join(" "));
