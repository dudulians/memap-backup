import { useEffect, useState } from "react";
import { getSyncStatus, SYNC_EVENT, type SyncStatus } from "./index";

/** The iCloud sync state for Settings' one quiet line. */
export const useSyncStatus = (): SyncStatus => {
  const [s, setS] = useState<SyncStatus>(() => getSyncStatus().status);
  useEffect(() => {
    const on = () => setS(getSyncStatus().status);
    window.addEventListener(SYNC_EVENT, on);
    on();
    return () => window.removeEventListener(SYNC_EVENT, on);
  }, []);
  return s;
};
