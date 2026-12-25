// The end of onboarding v7 (Nov 6 2026; board 74 screens 6–7, board 75): after the first
// real check-in, "Your world has begun" — her topic's island appears, honestly at its first
// stage, with the ladder and the evenings to the next one; then a reminder as a sheet.
// "Tonight" (daytime onboarding): "Your world is waiting" + the reminder. All "Not sure":
// nothing saved, no reward. Events: memap-world-begun {date}, memap-world-waiting.
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { haptics } from "@/lib/haptics";
import { onbVariant, track } from "@/lib/analytics";
import { getEntries, getTrackers } from "@/lib/storage";
import { getDoorState } from "@/lib/doors";
import { art, artOf, islandEvenings, toNextStage } from "@/lib/globeArt";
import { islandName, islandOf, mapPicFor, type IslandId } from "@/lib/islands";
import { getNotificationSettings, markReminderOffered, openPhoneSettings, reminderOfferDue, requestNotificationPermissionDetailed, saveNotificationSettings, scheduleNotification } from "@/lib/notifications";
import { GrowthLadder } from "./IslandStats";
import { PlanetGlobe } from "./PlanetGlobe";
import { buildIslands, type Island } from "@/lib/islands";
import { avatarUrl, DEFAULT_AVATAR, getAvatar } from "@/lib/avatar";
import { offerPlusAtStart } from "@/lib/plus";

// "lost": reminders were on, then notifications were turned off in iPhone Settings (always the blocked card)
type Offer = "first" | "again" | "lost";
type Shown = { kind: "begun"; island: IslandId; days: number; date: string; islands: Island[]; dayMap: Record<string, number> } | { kind: "waiting" } | { kind: "nothing"; date: string; ids?: string[] } | { kind: "remind"; which?: Offer; blocked?: boolean };
const TIMES = ["20:00", "21:00", "22:00"];

/** The evening reminder offer. "again" = the second and last offer, on another day (v202); "blocked" = the phone
 *  said no to notifications, so only iPhone Settings can turn them on: the card opens it, and coming back with
 *  them allowed switches the reminder on (afterSettingsTrip in notifications.ts). */
const Reminder = ({ onDone, inline = false, which = "first", blocked = false }: { onDone: () => void; inline?: boolean; which?: Offer; blocked?: boolean }) => {
  const { t } = useTranslation();
  const [time, setTime] = useState(() => { const s = getNotificationSettings().time; return TIMES.includes(s) ? s : "21:00"; });
  const [other, setOther] = useState(false);
  // shown inside onboarding's own screens (Tonight, variant C): that was the first offer
  useEffect(() => { if (which !== "lost" && reminderOfferDue() === "first") markReminderOffered("first"); }, []);
  const notNow = () => { haptics.tap(); track("onboarding_reminder", { on: false, which, ...(blocked ? { blocked: true } : {}) }); onDone(); };
  if (blocked) return (
    <div className={cn(inline ? "surface mt-5 rounded-[22px] px-4 py-4" : "")}>
      <p className="text-ms-lead font-bold leading-tight">{t("onb7.blockedTitle")}</p>
      <p className="mt-1 text-ms-main font-semibold text-muted-foreground">{t("onb7.blockedLine")}</p>
      <button type="button" onClick={() => { haptics.tap(); track("onboarding_reminder", { on: true, which, blocked: true }); void openPhoneSettings("offer"); onDone(); }}
        className="raised-btn mt-4 w-full justify-center">{t("onb7.openSettings")}</button>
      <button type="button" onClick={notNow} className="mt-1 h-11 w-full text-ms-main font-bold text-muted-foreground">{t("onb7.notNow")}</button>
    </div>
  );
  const turnOn = async () => {
    haptics.tap();
    track("onboarding_reminder", { on: true, time, which });
    try {
      const r = await requestNotificationPermissionDetailed();
      if (r.granted) { const next = { ...getNotificationSettings(), enabled: true, time }; saveNotificationSettings(next); await scheduleNotification(next); }
    } catch { /* never blocks */ }
    onDone();
  };
  return (
    <div className={cn(inline ? "surface mt-5 rounded-[22px] px-4 py-4" : "")}>
      <p className="text-ms-lead font-bold leading-tight">{t(which === "again" ? "onb7.againTitle" : "onb7.remindTitle")}</p>
      <p className="mt-1 text-ms-main font-semibold text-muted-foreground">{t(which === "again" ? "onb7.againLine" : "onb7.remindLine")}</p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {TIMES.map((x) => (
          <button key={x} type="button" aria-pressed={!other && time === x} onClick={() => { haptics.tap(); setOther(false); setTime(x); }}
            className={cn("surface h-12 rounded-[16px] text-ms-main font-bold tabular-nums", !other && time === x && "pick-on")}>{x}</button>
        ))}
        {other ? (
          <input type="time" value={time} onChange={(e) => setTime(e.target.value || "21:00")} aria-label={t("onb7.remindOther")}
            className="surface pick-on h-12 rounded-[16px] px-3 text-center text-ms-main font-bold outline-none" />
        ) : (
          <button type="button" onClick={() => { haptics.tap(); setOther(true); }} className="surface h-12 rounded-[16px] text-ms-main font-bold">{t("onb7.remindOther")}</button>
        )}
      </div>
      <button type="button" onClick={() => void turnOn()} className="raised-btn mt-4 w-full justify-center">{t("onb7.remindOn")}</button>
      <button type="button" onClick={notNow} className="mt-1 h-11 w-full text-ms-main font-bold text-muted-foreground">{t("onb7.notNow")}</button>
    </div>
  );
};

export const WorldBegun = () => {
  const { t } = useTranslation();
  const [shown, setShown] = useState<Shown | null>(null);
  const [sheet, setSheet] = useState(false);
  /** the reminder was offered; and the tour waits for it ("Show me around" tapped first) */
  const asked = useRef(false), tourAfter = useRef(false);

  useEffect(() => {
    const begun = async (e: Event) => {
      const { date, ids } = (e as CustomEvent<{ date: string; ids?: string[] }>).detail ?? {};
      const [trackers, entries] = await Promise.all([getTrackers(), getEntries()]);
      const saved = entries.filter((x) => x.date === date && typeof x.value === "boolean");
      // variant C (Nov 8 2026): no "Your world has begun" and no tour — the reminder, then Today
      if (onbVariant() === "C") {
        track("world_begun", { saved: saved.length, short: true });
        // the free month first (plus.ts), then the reminder
        await offerPlusAtStart();
        if (!getNotificationSettings().enabled) setShown({ kind: "remind" });
        else window.dispatchEvent(new CustomEvent("memap-switch-tab", { detail: { tab: "cards" } }));
        return;
      }
      // the Today tour comes after this screen: the path's hints and the reminder wait for it (Tips.todayTourOver)
      try { localStorage.setItem("memap_tour_today", "pending"); } catch { /* they may come early */ }
      if (saved.length === 0) { setShown({ kind: "nothing", date, ids }); track("world_begun", { saved: 0 }); return; }
      const door = getDoorState();
      const main = trackers.find((x) => x.id === door?.trackerId) ?? trackers.find((x) => x.id === saved[0].trackerId);
      const island = main ? islandOf(main) : ("other" as IslandId);
      const days = islandEvenings(trackers, entries).get(island) ?? 1;
      // her islands on the globe, each at its stage (her pick, Nov 15 2026: «Your world has begun» with her islands)
      const islands = buildIslands(trackers, entries).filter((i) => i.trackerIds.length > 0);
      const dayMap = Object.fromEntries(islandEvenings(trackers, entries));
      setShown({ kind: "begun", island, days, date, islands, dayMap });
      track("world_begun", { saved: saved.length, island });
      // the reminder comes after the joy, not over it (QA, Nov 8 2026: it slid up after 1.6 s and hid
      // "Show me around"): it's asked when she taps the button, before the tour
      asked.current = false; tourAfter.current = false;
    };
    const waiting = () => { try { localStorage.setItem("memap_tour_today", "pending"); } catch { /* fine */ } setShown({ kind: "waiting" }); track("world_waiting"); };
    // a finished step (EveningPath, v202): the reminder offer, first or again, or Settings when the phone said no
    const remind = (e: Event) => {
      const d = (e as CustomEvent<{ which?: Offer; blocked?: boolean }>).detail ?? {};
      if (!d.blocked && getNotificationSettings().enabled) return;
      track("reminder_offer_shown", { which: d.which ?? "first", blocked: !!d.blocked });
      setShown({ kind: "remind", which: d.which, blocked: d.blocked });
    };
    window.addEventListener("memap-world-begun", begun);
    window.addEventListener("memap-world-waiting", waiting);
    window.addEventListener("memap-ask-reminder", remind);
    return () => { window.removeEventListener("memap-world-begun", begun); window.removeEventListener("memap-world-waiting", waiting); window.removeEventListener("memap-ask-reminder", remind); };
  }, []);

  if (!shown) return null;
  const close = () => { setSheet(false); setShown(null); };
  if (shown.kind === "remind") {
    const done = () => { close(); window.dispatchEvent(new CustomEvent("memap-switch-tab", { detail: { tab: "cards" } })); };
    return (
      <div className="bleed-x fixed inset-0 z-[95] flex items-end bg-[rgba(14,24,60,.32)] animate-fade-in" onClick={done}>
        <div role="dialog" aria-modal="true" aria-label={t(shown.blocked ? "onb7.blockedTitle" : shown.which === "again" ? "onb7.againTitle" : "onb7.remindTitle")} data-reminder-offer={shown.which === "lost" ? "lost" : shown.blocked ? "blocked" : shown.which ?? "first"} className="sheet-wide w-full rounded-t-[28px] bg-white px-5 pb-safe pt-3 dark:bg-[hsl(var(--surface))]" onClick={(e) => e.stopPropagation()}>
          <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-foreground/15" />
          <Reminder onDone={done} which={shown.which} blocked={shown.blocked} />
        </div>
      </div>
    );
  }
  // her note, Nov 6 2026: after onboarding nothing showed Today and its steps. Every
  // ending goes on to Today and the tour of it, then the World ("Look around").
  const closeAndTour = async () => {
    // the free first month, right after onboarding (her decision, Dec 25 2026: «скачивали, сразу делали пробный период»);
    // nothing is shown to whoever has everything open already
    await offerPlusAtStart();
    window.dispatchEvent(new CustomEvent("memap-switch-tab", { detail: { tab: "cards" } }));
    window.dispatchEvent(new CustomEvent("memap-start-tour", { detail: { part: "today" } }));
    window.setTimeout(close, 320);
  };
  const left = shown.kind === "begun" ? toNextStage(shown.days) : null;

  return (
    <div className="bleed-x fixed inset-0 z-[90] flex flex-col bg-background animate-fade-in" role="dialog" aria-modal="true"
      aria-label={shown.kind === "begun" ? t("onb7.begunTitle") : shown.kind === "waiting" ? t("onb7.waitTitle") : t("onb7.nothingTitle")}>
      <div aria-hidden="true" className="memap-sea-bg memap-path-bg pointer-events-none absolute inset-0 -z-10" />
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col overflow-y-auto px-5 pb-safe pt-safe">
        {shown.kind === "begun" ? (
          <div data-begun-globe className="relative -mx-5 mt-4 h-[300px]" aria-hidden="true">
            <PlanetGlobe decor sky={false} islands={shown.islands} routes={[]} avatar={avatarUrl(getAvatar() ?? DEFAULT_AVATAR)} days={shown.dayMap} labels={shown.islands.map((i) => i.id)} onOpen={() => undefined} />
          </div>
        ) : (
        <div className="relative mx-auto mt-10 flex h-[230px] w-full items-end justify-center" aria-hidden="true">
          <span className="relative block w-[46%] opacity-90">
            <img className="art-day block w-full" src={art("cloud_island_03", false)} alt="" />
            <img className="art-night block w-full" src={art("cloud_island_03", true)} alt="" />
          </span>
        </div>
        )}
        {shown.kind === "begun" && (
          <>
            <h1 className="mt-2 text-center text-ms-title font-bold leading-tight tracking-tight">{t("onb7.begunTitle")}</h1>
            <p className="mt-2 text-center text-ms-main font-semibold leading-snug text-muted-foreground">{t("onb7.begunLine", { island: islandName(t, shown.island) })}</p>
            <div className="mt-5"><GrowthLadder island={shown.island} days={shown.days} /></div>
            {left !== null && <p className="text-center text-ms-main font-bold text-[hsl(var(--coin-teal))]">{t("onb7.begunNext", { count: left })}</p>}
            <div className="min-h-6 flex-1" />
            <button type="button" onClick={() => {
              haptics.tap();
              // the reminder now waits for the end of the first evening (EveningPath, Nov 15 2026)
              void closeAndTour();
            }}
              className="raised-btn mb-5 w-full justify-center">{t("onb7.showAround")} <ArrowRight className="h-5 w-5" strokeWidth={2.6} /></button>
          </>
        )}
        {shown.kind === "waiting" && (
          <>
            <h1 className="mt-6 text-center text-ms-title font-bold leading-tight tracking-tight">{t("onb7.waitTitle")}</h1>
            <p className="mt-2 text-center text-ms-main font-semibold leading-snug text-muted-foreground">{t("onb7.waitLine")}</p>
            {getNotificationSettings().enabled
              ? <><div className="min-h-6 flex-1" /><button type="button" onClick={() => { haptics.tap(); void closeAndTour(); }} className="raised-btn mb-5 w-full justify-center">{t("onb7.showAround")} <ArrowRight className="h-5 w-5" strokeWidth={2.6} /></button></>
              : <Reminder inline onDone={() => void closeAndTour()} />}
          </>
        )}
        {shown.kind === "nothing" && (
          <>
            <h1 className="mt-6 text-center text-ms-title font-bold leading-tight tracking-tight">{t("onb7.nothingTitle")}</h1>
            <p className="mt-2 text-center text-ms-main font-semibold leading-snug text-muted-foreground">{t("onb7.nothingLine")}</p>
            <div className="min-h-6 flex-1" />
            <button type="button" onClick={() => { haptics.tap(); const d = shown; close(); window.dispatchEvent(new CustomEvent("memap-first-checkin", { detail: { date: d.date, ids: d.ids } })); }}
              className="mb-1 h-11 w-full text-ms-main font-bold text-muted-foreground">{t("onb7.answerAgain")}</button>
            <button type="button" onClick={() => { haptics.tap(); void closeAndTour(); }} className="raised-btn mb-5 w-full justify-center">{t("onb7.showAround")} <ArrowRight className="h-5 w-5" strokeWidth={2.6} /></button>
          </>
        )}
      </div>
      {/* the reminder as a sheet over the reward */}
      {sheet && shown.kind === "begun" && (
        <div className="bleed-x fixed inset-0 z-[95] flex items-end bg-[rgba(14,24,60,.32)] animate-fade-in" onClick={() => setSheet(false)}>
          <div className="sheet-wide w-full rounded-t-[28px] bg-white px-5 pb-safe pt-3 dark:bg-[hsl(var(--surface))]" onClick={(e) => e.stopPropagation()}>
            <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-foreground/15" />
            <Reminder onDone={() => { if (tourAfter.current) void closeAndTour(); else setSheet(false); }} />
          </div>
        </div>
      )}
    </div>
  );
};
