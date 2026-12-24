// Prints every English answer clause in the past (src/lib/pastClause.ts), to read through after adding a question:
//   node scripts/check-past-clauses.mjs           all of them
//   node scripts/check-past-clauses.mjs --check   fails when a clause still holds a present-tense word
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { transformSync } from "esbuild";

const load = async (file) => {
  const out = join(mkdtempSync(join(tmpdir(), "past-")), "m.mjs");
  writeFileSync(out, transformSync(readFileSync(file, "utf8"), { loader: "ts", format: "esm" }).code);
  return import(pathToFileURL(out).href);
};
const { pastClause } = await load("src/lib/pastClause.ts");
const { S } = await load("src/lib/answerSentences.ts");
const bad = [];
const PRESENT = /\b(am|is|are|isn't|aren't|don't|doesn't|can't|has|have|does|do|feels?|gets?|goes|wants?|makes?|takes?|says?|hurts|stays?|keeps?|runs?)\b|'s (a|no|any)\b|'re\b/;
const all = [];
for (const [id, row] of Object.entries(S)) for (const [i, c] of [row[0], row[1]].entries()) {
  // the count sentence uses the clause as a result
  const res = c.includes("|") ? c.split("|")[1] : c;
  const p = pastClause(res);
  all.push(`${id} ${i === 0 ? "yes" : "no "}  ${p}`);
  if (PRESENT.test(p)) bad.push(`${id}: ${p}`);
}
if (!process.argv.includes("--check")) console.log(all.join("\n"));
// words that read as present but are right here ("didn't have", "didn't get")
const real = bad.filter((x) => !/(didn't|couldn't|wasn't|weren't) (really )?(have|get|do|feel|want|make|take|say|keep|run|stay)\b/.test(x));
console.log(`\n${all.length} clauses; to look at: ${real.length}`);
real.forEach((x) => console.log("  " + x));
if (process.argv.includes("--check") && real.length > 0) process.exit(1);
