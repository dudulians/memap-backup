// MeMap Plus on the screen (her decisions, Dec 24–25 2026; the rules are in src/lib/plus.ts). One host, six views:
// - offer: the free first month, right after onboarding, and wherever a Plus part is tapped (memap-plus {from, done});
// - open: it began; the reminder before the first payment is switched on here;
// - mine: what a subscriber has: their plan, both prices, the same table, another plan and the way to cancel (her ask,
//   Dec 26 2026, as other apps do it); only Apple can cancel, so its own window comes after the tap;
// - gift: whoever had MeMap before Plus, once: the same table, Plus is free for them for life ("чтобы это подсветили сильно"),
//   and it belongs to their Apple Account (her words, Dec 26 2026);
// - soon: in the last days of the free month, once, with the way to cancel right there;
// - ended: the free month or the subscription is over: what stays, and the way back.
// The price Apple takes is always the largest number of its line, the free version is always one tap away.
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { Bell, Check, CreditCard, FileText, FlaskConical, Gift, Link2, MessageCircleQuestion, Smartphone, Sparkles, UserRound, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { haptics } from "@/lib/haptics";
import { track } from "@/lib/analytics";
import { formatDate } from "@/lib/dateFormat";
import { mapPic } from "@/lib/islands";
import { whenClear } from "@/lib/spotlight";
import { FREE_QUESTIONS } from "@/lib/freeVersion";
import { getNotificationSettings, plusReminderOn, requestNotificationPermissionDetailed, scheduleNotification } from "@/lib/notifications";
import { buyPlus, isFree, managePlus, offerPlusAtStart, plusAccess, PLUS_ENDED, PLUS_EVENT, plusOffered, plusProducts, plusState, refreshPlus, REMIND_BEFORE, restorePlus, trialEnd, type PlusFrom, type PlusPlan, type PlusProduct, type PlusTrial } from "@/lib/plus";
import planetDay from "@/assets/globe/planet-day.webp";
import planetNight from "@/assets/globe/planet-night.webp";
import maluWave from "@/assets/malu/malu-wave.webp";
import maluCheer from "@/assets/malu/malu-cheer.webp";
import maluHeart from "@/assets/malu/malu-heart.webp";

type View = { kind: "offer"; from: PlusFrom; line?: string } | { kind: "open" } | { kind: "mine" } | { kind: "gift" } | { kind: "soon" };

const GIFT_SEEN = "memap_plus_gift_seen";
const SOON_SEEN = "memap_plus_soon_seen";
const get = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const put = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* shows again, harmless */ } };
/** onboarding was done before this start of the app */
const onboarded = get("memap_tour_seen") === "true";

const openDoc = (page: "TERMS" | "PRIVACY_POLICY") => { haptics.tap(); window.open(`https://memap-tracker.netlify.app/${page}.html`, "_blank", "noopener,noreferrer"); };

/** The planet with Malu in front of it. */
const HERO = {
  // on a short phone the small one makes room for the words
  small: { box: "h-[78px] w-[118px] [@media(max-height:925px)]:hidden", ball: "h-[73px] w-[73px]", malu: "h-[57px] w-[57px]" },
  mine: { box: "h-[78px] w-[118px] [@media(max-height:830px)]:hidden", ball: "h-[73px] w-[73px]", malu: "h-[57px] w-[57px]" },
  middle: { box: "h-[128px] w-[176px] [@media(max-height:780px)]:h-[86px] [@media(max-height:700px)]:hidden", ball: "h-[120px] w-[120px] [@media(max-height:780px)]:h-[82px] [@media(max-height:780px)]:w-[82px]", malu: "h-[88px] w-[88px] [@media(max-height:780px)]:h-[62px] [@media(max-height:780px)]:w-[62px]" },
  large: { box: "h-[196px] w-[240px]", ball: "h-[184px] w-[184px]", malu: "h-[124px] w-[124px]" },
};
const Hero = ({ malu, size = "large" }: { malu: string; size?: keyof typeof HERO }) => (
  <div aria-hidden="true" className={cn("relative mx-auto shrink-0", HERO[size].box)}>
    <img src={planetDay} alt="" className={cn("art-day absolute left-1/2 top-0 -translate-x-1/2 rounded-full object-cover", HERO[size].ball)} />
    <img src={planetNight} alt="" className={cn("art-night absolute left-1/2 top-0 -translate-x-1/2 rounded-full object-cover", HERO[size].ball)} />
    <img src={malu} alt="" className={cn("absolute bottom-0 right-0 object-contain", HERO[size].malu)} />
  </div>
);

const PARTS = ["links", "try", "act", "questions", "report", "year"] as const;
type Part = (typeof PARTS)[number];
const partIcon = (p: Part) => {
  const c = "h-5 w-5 text-[hsl(var(--coin-teal))]";
  if (p === "act") return <img src={mapPic("lighthouse")} alt="" className="h-6 w-5 object-contain" />;
  const Icon = p === "links" ? Link2 : p === "try" ? FlaskConical : p === "questions" ? MessageCircleQuestion : p === "year" ? Sparkles : FileText;
  return <Icon className={c} strokeWidth={2.4} />;
};
/** How much of a part the free version has; none said = not in it. */
const FREE_HAS: Partial<Record<Part, number>> = { links: 1, try: 1, questions: FREE_QUESTIONS };
/** Free and Plus side by side (her ask, Dec 25 2026: "показать прям человеку таблицу"), the part just tapped first. */
const Compare = ({ first, tight }: { first?: PlusFrom; /** smaller words on the smallest phones, where more stands under the table */ tight?: boolean }) => {
  const { t } = useTranslation();
  const list = [...PARTS].sort((a, b) => Number(b === first) - Number(a === first));
  // each column has its own band, so that both read as columns: the free one paler (her note, Dec 26 2026)
  const freeBand = "bg-[hsl(var(--coin-teal)/0.07)]", plusBand = "bg-[hsl(var(--coin-teal)/0.18)]";
  const cell = "py-[7px] text-center align-middle [@media(min-height:831px)_and_(max-height:960px)]:py-[5px] [@media(max-height:830px)]:py-[4px] [@media(max-height:700px)]:py-[1px]";
  return (
    <table data-plus-parts className="surface mt-3.5 w-full border-separate border-spacing-0 overflow-hidden rounded-[20px] [@media(max-height:830px)]:mt-2.5">
      <thead>
        <tr className="text-ms-small font-extrabold">
          <td />
          <th scope="col" className={cn(freeBand, "whitespace-nowrap px-1.5 pb-0.5 pt-2.5 text-muted-foreground [@media(max-height:830px)]:pt-1.5")}>{t("plus.colFree")}</th>
          <th scope="col" className={cn(plusBand, "px-1 pb-0.5 pt-2.5 text-[hsl(var(--coin-teal))] [@media(max-height:830px)]:pt-1.5")}>{t("plus.tag")}</th>
        </tr>
      </thead>
      <tbody>
        {list.map((p) => (
          <tr key={p} data-part={p} className={cn("text-ms-main font-bold leading-tight", tight && "[@media(max-height:600px)]:text-ms-small")}>
            <th scope="row" className={cn(cell, "pl-3 pr-0 !text-left font-bold")}>
              <span className="flex min-h-[26px] items-center gap-2 [@media(max-height:700px)]:min-h-6"><span aria-hidden="true" className="grid w-5 shrink-0 place-items-center">{partIcon(p)}</span>{t(`plus.row.${p}`)}</span>
            </th>
            <td className={cn(cell, freeBand, "w-[68px] tabular-nums text-muted-foreground")}>{FREE_HAS[p] ?? <span aria-label={t("plus.notIn")}>–</span>}</td>
            <td className={cn(cell, plusBand, "w-[56px]")}>
              {FREE_HAS[p] ? t("plus.all") : <Check role="img" aria-label={t("plus.isIn")} className="mx-auto h-5 w-5 text-[hsl(var(--coin-teal))]" strokeWidth={3.4} />}
            </td>
          </tr>
        ))}
        <tr aria-hidden="true"><td className="h-1.5 [@media(max-height:700px)]:h-1" /><td className={freeBand} /><td className={plusBand} /></tr>
      </tbody>
    </table>
  );
};

const useDay = () => {
  const { i18n } = useTranslation();
  return (d: Date | number) => formatDate(new Date(d), i18n.language, { day: "numeric", month: "long" });
};
const daysBefore = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() - n); return x; };
const trialDays = (tr: PlusTrial) => Math.round((trialEnd(tr).getTime() - Date.now()) / 86_400_000);

/** The reminder and the first payment, with their dates. */
const Steps = ({ end, price, remind }: { end: Date; price: string; remind: boolean }) => {
  const { t } = useTranslation();
  const day = useDay();
  return (
    <ul data-plus-steps className="mt-3 space-y-0.5 px-1 [@media(max-height:830px)]:mt-2">
      {remind && <li className="flex items-center [@media(max-height:700px)]:hidden gap-2.5 text-ms-main leading-snug"><Bell className="h-5 w-5 shrink-0 text-[hsl(var(--coin-teal))]" strokeWidth={2.4} /><span className="min-w-0"><b className="font-bold">{day(daysBefore(end, REMIND_BEFORE))}</b><span className="font-semibold text-muted-foreground"> · {t("plus.stepRemind")}</span></span></li>}
      <li className="flex items-center gap-2.5 text-ms-main leading-snug"><CreditCard className="h-5 w-5 shrink-0 text-[hsl(var(--coin-teal))]" strokeWidth={2.4} /><span className="min-w-0"><b className="font-bold">{day(end)}</b><span className="font-semibold text-muted-foreground"> · {t("plus.stepPay", { price })}</span></span></li>
    </ul>
  );
};

const Docs = ({ children }: { children?: ReactNode }) => {
  const { t } = useTranslation();
  return (
    <p className="flex items-center justify-center gap-5 pb-2 [@media(max-height:700px)]:pb-0.5 text-ms-small font-semibold text-muted-foreground">
      <button type="button" onClick={() => openDoc("TERMS")} className="min-h-9">{t("plus.terms")}</button>
      <button type="button" onClick={() => openDoc("PRIVACY_POLICY")} className="min-h-9">{t("plus.privacy")}</button>
      {children}
    </p>
  );
};

/** The whole-screen frame of every view: what it says scrolls, its buttons stay in view. */
const Screen = ({ label, name, children, foot, onX }: { label: string; name: string; children: ReactNode; foot: ReactNode; /** a cross in the corner, where no button below closes the screen */ onX?: () => void }) => {
  const { t } = useTranslation();
  return (
  // "Everything is open" takes the offer's place at once: a fade would show the screen under both
  <div data-plus={name} role="dialog" aria-modal="true" aria-label={label} className={cn("bleed-x fixed inset-0 z-[96] flex flex-col bg-background", name !== "open" && "animate-fade-in")}>
    <div className="relative mx-auto flex min-h-0 w-full max-w-md flex-1 flex-col pt-safe">
      {onX && <div className="relative z-10 h-0"><button type="button" data-plus-x aria-label={t("common.close")} onClick={() => { haptics.tap(); onX(); }} className="absolute right-3 top-1.5 grid h-11 w-11 place-items-center rounded-full text-foreground"><X className="h-6 w-6" strokeWidth={2.2} /></button></div>}
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-5 pb-3 pt-4 [@media(max-height:880px)]:pb-1 [@media(max-height:880px)]:pt-1.5"><div className="my-auto">{children}</div></div>
      <div className="shrink-0 px-5 pb-safe pt-2">{foot}</div>
    </div>
  </div>
  );
};

/** The year and the month side by side; under each price one short word: how much less, "Your plan", or when it begins. */
const Plans = ({ list, plan, onPick, busy, under }: { list: PlusProduct[]; plan: PlusPlan; onPick: (p: PlusPlan) => void; busy?: boolean; under?: (p: PlusPlan) => string | undefined }) => {
  const { t } = useTranslation();
  const month = list.find((x) => x.plan === "month"), year = list.find((x) => x.plan === "year");
  // never rounded up: 49.9% is said as 49%
  const save = month && year ? Math.floor((1 - year.value / (month.value * 12)) * 100) : 0;
  return (
    <div role="radiogroup" aria-label={t("plus.name")} className="mt-3 grid grid-cols-2 gap-2.5 [@media(max-height:700px)]:mt-2">
      {list.map((x) => {
        const word = under?.(x.plan) ?? (x.plan === "year" && save > 0 ? t("plus.save", { n: save }) : undefined);
        return (
          <button key={x.plan} type="button" role="radio" aria-checked={plan === x.plan} data-plus-plan={x.plan} disabled={busy}
            onClick={() => { haptics.tap(); onPick(x.plan); }}
            className={cn("surface flex min-h-[82px] flex-col items-start justify-center rounded-[18px] px-3.5 py-2.5 text-left [@media(max-height:700px)]:py-1.5", plan === x.plan && "pick-on")}>
            <span className="flex w-full items-center justify-between gap-1 text-ms-main font-bold leading-snug">{t(x.plan === "year" ? "plus.year" : "plus.month")}
              {plan === x.plan && <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[hsl(var(--coin-teal))] text-white"><Check className="h-3.5 w-3.5" strokeWidth={3.2} /></span>}
            </span>
            <span className="text-ms-title font-bold leading-tight tabular-nums">{x.price}</span>
            {word && <span className="text-ms-small font-bold text-[hsl(var(--coin-teal))]">{word}</span>}
          </button>
        );
      })}
    </div>
  );
};

const usePer = () => { const { t } = useTranslation(); return (plan: PlusPlan, price: string) => t(plan === "year" ? "plus.perYear" : "plus.perMonth", { price }); };

const Offer = ({ from, line, onClose, onOpened }: { from: PlusFrom; line?: string; onClose: () => void; onOpened: () => void }) => {
  const { t } = useTranslation();
  const list = plusProducts();
  const [plan, setPlan] = useState<PlusPlan>(list[0]?.plan ?? "year");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [, again] = useState(0);
  const p = list.find((x) => x.plan === plan) ?? list[0];
  useEffect(() => { track("plus_shown", { from, trial: !!plusProducts().some((x) => x.trial) }); }, [from]);
  // no internet when the screen opened: asked again
  useEffect(() => { if (!plusProducts().length) void refreshPlus().then(() => again((n) => n + 1)); }, []);
  const buy = async () => {
    if (!p || busy) return;
    haptics.tap(); setBusy(true); setNote(null);
    track("plus_choice", { action: "start", plan: p.plan, from, trial: !!p.trial });
    const r = await buyPlus(p.plan);
    setBusy(false);
    if (r === "done") { haptics.success(); onOpened(); return; }
    track("plus_choice", { action: r, plan: p.plan, from });
    if (r === "pending") setNote(t("plus.pending"));
    if (r === "failed") setNote(t("plus.failed"));
  };
  const restore = async () => {
    haptics.tap(); setBusy(true); setNote(null);
    const ok = await restorePlus();
    setBusy(false);
    if (ok) onOpened(); else setNote(t("plus.noRestore"));
  };
  const close = () => { haptics.tap(); track("plus_choice", { action: "close", from }); onClose(); };
  const ended = from === "ended";
  const tr = p?.trial ?? null;
  const perOf = usePer(), per = (x: PlusProduct) => perOf(x.plan, x.price);
  // Apple's rule for a subscription screen: how long it is free and what is paid after it, the price no smaller than the free time
  const title = ended ? t("plus.endedTitle") : !tr ? t("plus.name") : tr.n === 1 ? t(`plus.title.${tr.unit}`, { price: per(p!) }) : t("plus.titleN", { len: t(`plus.len.${tr.unit}`, { count: tr.n }), price: per(p!) });
  return (
    <Screen name="offer" label={title}
      foot={<>
        {note && <p data-plus-note role="status" className="pb-2 text-center text-ms-main font-bold leading-snug">{note}</p>}
        <button type="button" data-plus-buy disabled={!p || busy} onClick={() => void buy()} className="raised-btn w-full justify-center">
          {busy ? t("plus.busy") : !p ? t("plus.busy") : !tr ? t("plus.buy") : tr.n === 1 && tr.unit === "month" ? t("plus.startMonth") : t("plus.startFree")}
        </button>
        {p && <p data-plus-terms className="mt-2.5 text-center text-ms-small font-semibold leading-snug text-muted-foreground [text-wrap:balance]">
          {tr ? t("plus.then", { price: per(p) }) : t("plus.thenNoTrial", { price: per(p) })}
        </p>}
        <button type="button" data-plus-close onClick={close} disabled={busy} className="mt-1 h-11 w-full text-ms-main font-bold text-foreground">{t("plus.without")}</button>
        <Docs><button type="button" data-plus-restore onClick={() => void restore()} disabled={busy} className="min-h-9">{t("plus.restore")}</button></Docs>
      </>}>
      <Hero malu={maluWave} size="small" />
      {/* Apple: the subscription's own name stands on the screen that sells it */}
      {title !== t("plus.name") && <p data-plus-name className="mt-1 text-center text-ms-small font-extrabold leading-tight text-[hsl(var(--coin-teal))] [@media(max-height:700px)]:mt-0">{t("plus.name")}</p>}
      <h1 className="mt-1 text-center text-ms-title font-bold leading-tight tracking-tight [text-wrap:balance] [@media(max-height:700px)]:mt-0">{title}</h1>
      {ended && <p className="mt-2 text-center text-ms-main font-semibold leading-snug text-muted-foreground">{t("plus.endedLine")}</p>}
      {line && !ended && <p data-plus-why className="mt-1.5 text-center text-ms-main font-semibold leading-snug text-muted-foreground [text-wrap:balance]">{line}</p>}
      <Compare first={from} />
      {p?.trial && !ended && !line && <Steps end={trialEnd(p.trial)} price={p.price} remind={trialDays(p.trial) > REMIND_BEFORE} />}
      {list.length > 0 && <Plans list={list} plan={plan} onPick={setPlan} busy={busy} />}
    </Screen>
  );
};

/** What a subscriber has. Another plan is bought here, in Apple's sheet; it takes over when the time already open ends. */
const Mine = ({ onClose }: { onClose: () => void }) => {
  const { t } = useTranslation();
  const day = useDay(), per = usePer();
  const [, again] = useState(0);
  const s = plusState(), list = plusProducts();
  // just switched, and the App Store hasn't said it back yet
  const [asked, setAsked] = useState<PlusPlan | null>(null);
  const off = s?.renews === false;
  const next = off ? undefined : s?.next ?? (asked && asked !== s?.plan ? asked : undefined);
  const coming = next ?? s?.plan ?? "year";
  const [plan, setPlan] = useState<PlusPlan>(coming);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [reminds, setReminds] = useState(false);
  useEffect(() => { setPlan(coming); }, [coming]);
  useEffect(() => {
    void plusReminderOn().then(setReminds);
    void refreshPlus().then(() => again((n) => n + 1)); // it may have been changed in the phone's own Settings
    const on = () => { if (plusAccess() !== "plus") onClose(); else again((n) => n + 1); };
    window.addEventListener(PLUS_EVENT, on);
    return () => window.removeEventListener(PLUS_EVENT, on);
  }, [onClose]);
  if (!s) return null;
  const until = s.until ?? Date.now(), date = day(until);
  const price = (p: PlusPlan) => list.find((x) => x.plan === p)?.price ?? (p === coming ? s.price : undefined);
  const other = plan !== coming && !!price(plan);
  const manage = async (action: string) => { haptics.tap(); track("plus_choice", { action, plan: s.plan ?? "", from: "mine" }); setNote(null); setAsked(null); await managePlus(); again((n) => n + 1); };
  const change = async () => {
    if (busy) return;
    // back to the plan that is still running: it is already theirs, so there is nothing to buy; the choice is in Apple's window
    if (plan === s.plan) { void manage("back"); return; }
    haptics.tap(); setBusy(true); setNote(null);
    track("plus_choice", { action: "switch", plan, from: "mine" });
    const r = await buyPlus(plan);
    setBusy(false);
    if (r === "done") { haptics.success(); setAsked(plan); }
    if (r === "pending") setNote(t("plus.pending"));
    if (r === "failed") setNote(t("plus.failed"));
  };
  const title = off ? t("plus.mineUntil", { date }) : s.trial ? t("plus.mineTrial", { date }) : t("plus.mineRenews", { date });
  const pay = price(coming);
  const remindDay = daysBefore(new Date(until), REMIND_BEFORE).getTime();
  return (
    <Screen name="mine" label={t("plus.name")} onX={onClose}
      foot={<>
        {note && <p data-plus-note role="status" className="pb-2 text-center text-ms-main font-bold leading-snug">{note}</p>}
        {/* its place is kept, so that nothing jumps when another plan is picked */}
        <div className="min-h-[90px] [@media(max-height:600px)]:min-h-0">
        {other ? <>
          <button type="button" data-plus-switch disabled={busy} onClick={() => void change()} className="raised-btn w-full justify-center">{busy ? t("plus.busy") : t(plan === "year" ? "plus.toYear" : "plus.toMonth")}</button>
          <p data-plus-terms className="mt-2.5 text-center text-ms-small font-semibold leading-snug text-muted-foreground">{t("plus.toPrice", { price: per(plan, price(plan)!), date })}</p>
        </> : off && <button type="button" data-plus-keep onClick={() => void manage("keep")} className="raised-btn w-full justify-center">{t("plus.keep")}</button>}
        </div>
        {!off && <button type="button" data-plus-cancel onClick={() => void manage("manage")} disabled={busy} className="mt-1 h-11 w-full text-ms-main font-bold text-foreground">{t("plus.cancelSub")}</button>}
        <Docs />
      </>}>
      <Hero malu={maluHeart} size="mine" />
      <p data-plus-name className="mt-1 text-center text-ms-small font-extrabold leading-tight text-[hsl(var(--coin-teal))] [@media(max-height:700px)]:mt-0 [@media(max-height:600px)]:pt-7">{t("plus.name")}</p>
      <h1 className="mt-1 text-center text-ms-title font-bold leading-tight tracking-tight [text-wrap:balance] [@media(max-height:700px)]:mt-0 [@media(max-height:700px)]:text-ms-lead">{title}</h1>
      {off ? <p data-plus-after className="mt-1.5 text-center text-ms-main font-semibold leading-snug text-muted-foreground">{t("plus.mineAfter")}</p>
        : !s.trial && pay && <p data-plus-after className="mt-1.5 text-center text-ms-main font-semibold leading-snug text-muted-foreground">{per(coming, pay)}</p>}
      <Compare />
      {!off && s.trial && pay && <Steps end={new Date(until)} price={pay} remind={reminds && remindDay > Date.now()} />}
      {list.length > 0 && <Plans list={list} plan={plan} onPick={(p) => { setNote(null); setPlan(p); }} busy={busy} under={(p) => (p === s.plan ? t("plus.minePlan") : p === next ? t("plus.mineFrom", { date }) : undefined)} />}
    </Screen>
  );
};

/** It began. "Remind me" asks the phone for notifications only here, when the reason for them is on the screen. */
const Opened = ({ onClose }: { onClose: () => void }) => {
  const { t } = useTranslation();
  const day = useDay();
  const s = plusState();
  const remindAt = s?.trial && s.until ? daysBefore(new Date(s.until), REMIND_BEFORE) : null;
  const [ask, setAsk] = useState<boolean | null>(null);
  useEffect(() => { void plusReminderOn().then((on) => setAsk(!on)); }, []);
  const canAsk = !!remindAt && remindAt.getTime() > Date.now() && ask === true;
  const remind = async () => {
    haptics.tap();
    let granted = false;
    try { granted = (await requestNotificationPermissionDetailed()).granted; if (granted) await scheduleNotification(getNotificationSettings()); } catch { /* the card in the app still says it */ }
    track("plus_reminder", { on: granted });
    onClose();
  };
  return (
    <Screen name="open" label={t("plus.openTitle")}
      foot={canAsk
        ? <><button type="button" data-plus-remind onClick={() => void remind()} className="raised-btn w-full justify-center"><Bell className="h-5 w-5" strokeWidth={2.4} />{t("plus.remindMe")}</button>
          <button type="button" data-plus-go onClick={() => { haptics.tap(); onClose(); }} className="mb-2 mt-1 h-11 w-full text-ms-main font-bold text-muted-foreground">{t("onb7.notNow")}</button></>
        : <button type="button" data-plus-go onClick={() => { haptics.tap(); onClose(); }} className="raised-btn mb-5 w-full justify-center">{t("plus.go")}</button>}>
      <Hero malu={maluCheer} />
      <h1 className="mt-5 text-center text-ms-title font-bold leading-tight tracking-tight">{t("plus.openTitle")}</h1>
      {s?.trial && s.until && <p className="mt-2 text-center text-ms-main font-semibold leading-snug text-muted-foreground">{t("plus.openLine", { date: day(s.until) })}</p>}
      {canAsk && remindAt && <p className="mt-1 text-center text-ms-main font-semibold leading-snug text-muted-foreground">{t("plus.openRemind", { date: day(remindAt) })}</p>}
    </Screen>
  );
};

const GiftView = ({ onClose }: { onClose: () => void }) => {
  const { t } = useTranslation();
  return (
    <Screen name="gift" label={t("plus.giftTitle")}
      foot={<button type="button" data-plus-go onClick={() => { haptics.tap(); onClose(); }} className="raised-btn mb-5 w-full justify-center">{t("plus.giftGo")}</button>}>
      <Hero malu={maluHeart} size="middle" />
      <p className="mx-auto mt-2.5 flex w-fit items-center [@media(max-height:600px)]:hidden gap-1.5 text-ms-small font-extrabold uppercase tracking-[0.1em] text-[hsl(var(--coin-teal))]"><Gift className="h-4 w-4" strokeWidth={2.6} />{t("plus.giftTag")}</p>
      <h1 className="mt-1.5 text-center text-ms-title font-bold leading-tight tracking-tight [text-wrap:balance] [@media(max-height:600px)]:text-ms-lead">{t("plus.giftTitle")}</h1>
      <p className="mt-1.5 text-center text-ms-main font-semibold leading-snug text-muted-foreground [text-wrap:balance] [@media(max-height:600px)]:text-ms-small">{t("plus.giftLine")}</p>
      <Compare tight />
      <ul data-plus-account className="mt-3 space-y-1.5 text-ms-main font-bold leading-snug [@media(max-height:700px)]:mt-2 [@media(max-height:700px)]:space-y-0.5 [@media(max-height:600px)]:text-ms-small">
        <li className="flex items-start gap-2"><Smartphone className="mt-px h-5 w-5 shrink-0 text-[hsl(var(--coin-teal))]" strokeWidth={2.4} /><span className="min-w-0 [text-wrap:balance]">{t("plus.giftPhone")}</span></li>
        <li className="flex items-start gap-2"><UserRound className="mt-px h-5 w-5 shrink-0 text-[hsl(var(--coin-teal))]" strokeWidth={2.4} /><span className="min-w-0 [text-wrap:balance]">{t("plus.giftOther")}</span></li>
      </ul>
    </Screen>
  );
};

/** The last days before the first payment: a sheet with both ways, neither hidden. */
const Soon = ({ onClose }: { onClose: () => void }) => {
  const { t } = useTranslation();
  const day = useDay();
  const s = plusState();
  const price = s?.price ? t((s.next ?? s.plan) === "month" ? "plus.perMonth" : "plus.perYear", { price: s.price }) : null;
  const title = t("plus.soonTitle", { date: day(s?.until ?? Date.now()) });
  return (
    <div className="bleed-x fixed inset-0 z-[96] flex items-end bg-[rgba(14,24,60,.32)] animate-fade-in" onClick={onClose}>
      <div data-plus="soon" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()} className="sheet-wide w-full rounded-t-[28px] bg-white px-5 pb-safe pt-3 dark:bg-[hsl(var(--surface))]">
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-foreground/15" />
        <p className="text-ms-lead font-bold leading-tight">{title}</p>
        <p className="mt-1 text-ms-main font-semibold leading-snug text-muted-foreground">{price ? t("plus.soonLine", { price }) : t("plus.soonLineNoPrice")}</p>
        <button type="button" data-plus-go onClick={() => { haptics.tap(); track("plus_soon", { action: "keep" }); onClose(); }} className="raised-btn mt-4 w-full justify-center">{t("plus.keep")}</button>
        <button type="button" data-plus-cancel onClick={() => { haptics.tap(); track("plus_soon", { action: "manage" }); onClose(); void managePlus(); }} className="mb-2 mt-1 h-11 w-full text-ms-main font-bold text-muted-foreground">{t("plus.cancel")}</button>
      </div>
    </div>
  );
};

/** The one view that should come by itself now, if any. */
const dueNow = (): View | "start" | null => {
  const s = plusState(), access = plusAccess();
  if (!s || get("memap_tour_seen") !== "true") return null;
  if (access === "gift" && s.sold && !get(GIFT_SEEN)) return { kind: "gift" };
  if (access === "free") {
    if (get(PLUS_ENDED)) return { kind: "offer", from: "ended" };
    // onboarding ended without the App Store's answer: the offer comes at the next start
    if (onboarded && !plusOffered()) return "start";
  }
  if (access === "plus" && s.trial && s.renews !== false && s.until && get(SOON_SEEN) !== String(s.until)) {
    const from = daysBefore(new Date(s.until), REMIND_BEFORE).getTime();
    if (Date.now() >= from && Date.now() < s.until) return { kind: "soon" };
  }
  return null;
};

/** Seen = closed by the person, not merely drawn: an app shut a moment after the gift came shows it again next time. */
const settle = (v: View | null) => {
  if (v?.kind === "gift") put(GIFT_SEEN, "1");
  if (v?.kind === "soon") put(SOON_SEEN, String(plusState()?.until));
  if (v?.kind === "offer" && v.from === "ended") { try { localStorage.removeItem(PLUS_ENDED); } catch { /* shows again */ } }
};

export const PlusHost = () => {
  const [view, setView] = useState<View | null>(null);
  const done = useRef<(() => void) | null>(null);
  const shown = useRef(false);
  shown.current = !!view;

  useEffect(() => {
    const ask = (e: Event) => {
      const d = (e as CustomEvent<{ from: PlusFrom; line?: string; done: () => void }>).detail;
      done.current?.();
      done.current = d.done;
      setView({ kind: "offer", from: d.from, line: d.line });
    };
    const gift = () => setView({ kind: "gift" });
    window.addEventListener("memap-plus", ask);
    const mine = () => { if (plusAccess() === "plus") setView({ kind: "mine" }); };
    window.addEventListener("memap-plus-gift", gift);
    window.addEventListener("memap-plus-mine", mine);
    return () => { window.removeEventListener("memap-plus-mine", mine); window.removeEventListener("memap-plus", ask); window.removeEventListener("memap-plus-gift", gift); };
  }, []);

  // what comes by itself waits for a clear, calm screen (never over onboarding, a sheet or another moment)
  useEffect(() => {
    let off: (() => void) | null = null;
    const look = () => {
      off?.(); off = null;
      if (!dueNow()) return;
      off = whenClear(() => {
        off = null;
        const v = dueNow();
        if (!v || shown.current) return;
        if (v === "start") { void offerPlusAtStart(); return; }
        if (v.kind === "gift") track("plus_gift_shown");
        if (v.kind === "soon") track("plus_soon", { action: "shown" });
        setView(v);
      }, 1500);
    };
    const changed = () => {
      look();
      // what is open changed: the screens read again, and the reminders are laid out again (App.tsx)
      window.dispatchEvent(new Event("memap-settings-changed"));
    };
    look();
    window.addEventListener(PLUS_EVENT, changed);
    return () => { off?.(); window.removeEventListener(PLUS_EVENT, changed); };
  }, []);

  const close = useCallback(() => { settle(view); setView(null); const d = done.current; done.current = null; d?.(); }, [view]);
  useEffect(() => {
    if (!view) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopImmediatePropagation(); close(); } };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, [view, close]);

  if (!view) return null;
  // It opens over sheets too (Settings, a new island): an open sheet switches taps off for the whole page and closes at a
  // tap outside itself, so this one stands beside the page, takes its own taps and keeps them (Dec 25 2026).
  return createPortal(
    <div className="pointer-events-auto" onPointerDown={(e) => e.stopPropagation()}>
      {view.kind === "offer" ? <Offer from={view.from} line={view.line} onClose={close} onOpened={() => { settle(view); setView({ kind: "open" }); }} />
        : view.kind === "open" ? <Opened onClose={close} />
        : view.kind === "mine" ? <Mine onClose={close} />
        : view.kind === "gift" ? <GiftView onClose={close} />
        : <Soon onClose={close} />}
    </div>,
    document.body,
  );
};

/** Where a Plus part would be: what it is, and the way to it. */
export const PlusCard = ({ from, title, line }: { from: PlusFrom; title: string; line?: string }) => {
  const { t } = useTranslation();
  const trial = plusProducts().some((x) => x.trial);
  return (
    <button type="button" data-plus-card={from} onClick={() => { haptics.tap(); window.dispatchEvent(new CustomEvent("memap-plus", { detail: { from, line, done: () => undefined } })); }}
      className="surface flex w-full items-center gap-3 rounded-[22px] px-4 py-4 text-left active:scale-[0.99] transition-transform">
      <span className="icon-dot h-11 w-11 shrink-0">{partIcon((PARTS as readonly string[]).includes(from) ? from as Part : "links")}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-ms-main font-bold leading-snug">{title}</span>
        <span className="mt-0.5 block text-ms-small font-bold text-[hsl(var(--coin-teal))]">{t(trial ? "plus.cardTrial" : "plus.cardOpen")}</span>
      </span>
      <PlusTag />
    </button>
  );
};
/** The small mark on what is in Plus. */
export const PlusTag = () => { const { t } = useTranslation(); return <span className="shrink-0 rounded-full bg-[hsl(var(--coin-teal)/0.14)] px-2.5 py-1 text-ms-small font-extrabold text-[hsl(var(--coin-teal))]">{t("plus.tag")}</span>; };
/** Is this person on the free version? Follows a purchase at once. */
export const useFree = () => {
  const [free, setFree] = useState(isFree);
  useEffect(() => { const on = () => setFree(isFree()); window.addEventListener(PLUS_EVENT, on); return () => window.removeEventListener(PLUS_EVENT, on); }, []);
  return free;
};
