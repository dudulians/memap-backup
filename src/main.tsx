// iCloud sync starts before anything else (Dec 2 2026): a new phone signed into the same Apple ID gets its days back
// before the first screen, and every later save is noticed. Then the app itself (startApp.tsx).
import { bootSync } from "./lib/sync";
import { markArrival } from "./lib/plus";
import { askAge } from "./lib/ageSignal";
// the styles stay in the first file, so the page has its colours while the sync looks (no white flash)
import "./index.css";
// an iPhone Duo's side column (lib/sideSafe): marked before the first screen is drawn
import "./lib/sideSafe";

// before anything is written or comes back from iCloud: was MeMap used on this phone before Plus?
markArrival();
// may statistics and crash reports be sent? Asked first, so the answer is usually here before the app itself
void askAge();
void bootSync().finally(() => import("./startApp"));
