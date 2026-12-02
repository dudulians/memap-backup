// iCloud sync starts before anything else (Dec 2 2026): a new phone signed into the same Apple ID gets its days back
// before the first screen, and every later save is noticed. Then the app itself (startApp.tsx).
import { bootSync } from "./lib/sync";

void bootSync().finally(() => import("./startApp"));
