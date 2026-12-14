// Runs after every `npm install` / `npm ci` (package.json "postinstall"),
// on this computer and on Codemagic.
//
// vaul 0.9.9 (the bottom sheets) has a bug: when a finger leaves the sheet
// it calls onRelease() with the last pointer-move event, which is still
// empty if the finger never moved inside the sheet. That happens on iPhone
// when iOS cancels a touch on a text field (the keyboard opens or closes):
// the browser then fires "pointerout", vaul reads `null.target` and throws
// "null is not an object (evaluating 'e.target')".
// Sentry: JAVASCRIPT-REACT-5 and JAVASCRIPT-REACT-6 (Nov–Dec 2026, fields
// "Island name" and "Add a question here").
// The person sees nothing (vaul has already ended the drag by then), but
// every time it lands in Sentry as an error.
//
// The fix: stop at that line when there is no event, so the end of the drag
// stays exactly as before, just without the error.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const OLD = "if (!shouldDrag(event.target, false) || !swipeAmount";
const NEW = "if (!event || !shouldDrag(event.target, false) || !swipeAmount";

let problems = 0;
for (const name of ["index.mjs", "index.js"]) {
  const file = join(root, "node_modules", "vaul", "dist", name);
  if (!existsSync(file)) {
    console.warn(`[patch-vaul] ${file} is missing, nothing to patch`);
    problems++;
    continue;
  }
  const src = readFileSync(file, "utf8");
  if (src.includes(NEW)) {
    console.log(`[patch-vaul] vaul/dist/${name}: already patched`);
  } else if (src.split(OLD).length === 2) {
    writeFileSync(file, src.replace(OLD, NEW));
    console.log(`[patch-vaul] vaul/dist/${name}: patched`);
  } else {
    console.warn(`[patch-vaul] vaul/dist/${name}: the line has changed (new vaul version?), NOT patched`);
    problems++;
  }
}
// A missed patch must not stop a build: the bug only adds noise to Sentry.
if (problems) console.warn("[patch-vaul] check scripts/patch-vaul.mjs against the installed vaul");
