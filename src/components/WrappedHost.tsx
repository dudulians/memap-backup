// Opens the Wrapped on "memap-wrapped" and loads its code only then.
import { Suspense, lazy, useEffect, useState } from "react";
import { track } from "@/lib/analytics";
import { getEntries, getTrackers } from "@/lib/storage";
import { getNotes, type Note } from "@/lib/notes";
import { wrapYear } from "@/lib/wrapped";
import { askPlus } from "@/lib/plus";
import type { Tracker, TrackerEntry } from "@/types/tracker";

const Wrapped = lazy(() => import("./Wrapped"));

export const WrappedHost = () => {
  const [data, setData] = useState<{ trackers: Tracker[]; entries: TrackerEntry[]; notes: Note[]; year: number } | null>(null);
  useEffect(() => {
    const open = async () => {
      // the year is in Plus (her decision, Dec 25 2026)
      if (!(await askPlus("year"))) return;
      const [trackers, entries, notes] = await Promise.all([getTrackers(), getEntries(), getNotes()]);
      track("report_opened", { from: "wrapped" });
      setData({ trackers, entries, notes, year: wrapYear(entries) });
    };
    window.addEventListener("memap-wrapped", open);
    return () => window.removeEventListener("memap-wrapped", open);
  }, []);
  return data ? <Suspense fallback={null}><Wrapped {...data} onClose={() => setData(null)} /></Suspense> : null;
};
