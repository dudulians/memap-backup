import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { RESTORED_FLAG } from "@/lib/sync";

/** One calm line after a new phone got her days back from iCloud (Dec 2 2026). Shown once, goes by itself. */
export const SyncRestoredLine = () => {
  const { t } = useTranslation();
  const [on, setOn] = useState(() => { try { return sessionStorage.getItem(RESTORED_FLAG) === "1"; } catch { return false; } });
  useEffect(() => {
    if (!on) return;
    try { sessionStorage.removeItem(RESTORED_FLAG); } catch { /* shown once anyway */ }
    const timer = window.setTimeout(() => setOn(false), 5000);
    return () => window.clearTimeout(timer);
  }, [on]);
  if (!on) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 z-[90] flex justify-center px-6" style={{ top: "calc(env(safe-area-inset-top, 0px) + 12px)" }}>
      <p
        data-sync-restored
        role="status"
        onClick={() => setOn(false)}
        className="pointer-events-auto rounded-full bg-background px-5 py-2.5 text-ms-main font-semibold text-foreground shadow-[0_6px_24px_rgba(20,40,70,0.14)] animate-fade-in"
      >
        {t("settings.daysBack")}
      </p>
    </div>
  );
};
