// Opens the Wrapped on "memap-wrapped" and loads its code only then.
import { Suspense, lazy, useEffect, useState } from "react";
import { track } from "@/lib/analytics";
import { getEntries, getTrackers } from "@/lib/storage";
import { getNotes, type Note } from "@/lib/notes";
import { wrapPeriods, wrapYear, type WrapPeriod } from "@/lib/wrapped";
import { askPlus } from "@/lib/plus";
import type { Tracker, TrackerEntry } from "@/types/tracker";

const Wrapped = lazy(() => import("./Wrapped"));

export const WrappedHost = () => {
  const [data, setData] = useState<{ trackers: Tracker[]; entries: TrackerEntry[]; notes: Note[]; start: WrapPeriod } | null>(null);
  useEffect(() => {
    const open = async (e: Event) => {
      // the year and the month are in Plus (her decision, Dec 25 2026)
      if (!(await askPlus("year"))) return;
      const [trackers, entries, notes] = await Promise.all([getTrackers(), getEntries(), getNotes()]);
      const { years, months } = wrapPeriods(trackers, entries), start = (e as CustomEvent<WrapPeriod | null>).detail ?? wrapYear(years) ?? months[0];
      if (!start) return;
      track("report_opened", { from: "wrapped" });
      setData({ trackers, entries, notes, start });
    };
    window.addEventListener("memap-wrapped", open);
    return () => window.removeEventListener("memap-wrapped", open);
  }, []);
  return data ? <Suspense fallback={null}><Wrapped {...data} onClose={() => setData(null)} /></Suspense> : null;
};
