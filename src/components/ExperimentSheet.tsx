// "Test one change" (src/lib/experiments.ts): pick an island and one small
// change, try it for 7 days; then see how that island's hard days went on
// days with the change and without. Counts only, never a verdict. Same
// full-screen frame as the games. From an action point ("I'll try", Nov 5
// 2026) her plan is the first choice, the island is the question's own, and
// starting the test counts that action point again from today.
import { ideaTarget, ideasForIsland, ideasForQuestion, ideasOfQuestion, homeHarmLit } from "@/lib/topicIdeas";
import { answerClause, answerPhrase, cap } from "@/lib/answerPhrases";
/** a change on the days of a link's first thing ("On days you have your period: …") */
const SCOPED = "on:";
import { KindTag } from "./KindTag";
import { useEffect, useMemo, useRef, useState } from "react";
import { askPlus } from "@/lib/plus";
import i18n from "@/lib/i18n";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { Check, ChevronRight, FlaskConical, Sprout, X } from "lucide-react";
import { tryFromLines } from "@/lib/linkSeen";
import { cn } from "@/lib/utils";
import { haptics } from "@/lib/haptics";
import { track, useScreen  } from "@/lib/analytics";
import { playSparkle } from "@/lib/feedback";
import { Tracker, TrackerEntry } from "@/types/tracker";
import { buildIslands, islandName, mapPic, type IslandId } from "@/lib/islands";
import { HOME_HARM_IDS } from "@/lib/supportLines";
import { praiseFor, resultWords } from "@/lib/testResult";
import { periodIdea, periodTry, scopeOf, tryDayLine, tryDays, BED_FROM_WAKE, NIGHT_IDEAS, WATCH_IDEAS, answeredToday, beforeBed, bedtimeFrom, comparedBy, EXPERIMENT_DAYS, experimentDay, experimentResult, finishExperiment, ideasFor, overlapping, runningExperiments, triesLocked, setExperimentRemind, smartRemindTime, startExperiment, verdictOf, type Experiment } from "@/lib/experiments";
import { templateIdOf } from "@/lib/answerPhrases";
import { getNotificationSettings, requestNotificationPermissionDetailed, scheduleNotification } from "@/lib/notifications";
import { Bell } from "lucide-react";
import { countFromToday } from "@/lib/actionPoints";
import { art, artOf, islandEvenings } from "@/lib/globeArt";
import { Pressable } from "@/components/ui/pressable";
import { cardQuestion } from "@/lib/cardText";
import { busyIdeas, clockTime, goalOf, ideaOf, morningStep, testNameOf, testQuestionOf, quotedTestName } from "@/lib/testWords";
import { alreadyDoing, measuringQuestion } from "@/lib/alreadyDoing";
import { EVENING_AT } from "@/lib/pathSteps";
import { maybeRequestRating } from "@/lib/appRating";

/* Chosen: a teal ring and a teal tick (the Aurora kit, Nov 5 2026: no
   tinted backgrounds, one accent colour). */

const PLAN = "__plan";

interface ExperimentSheetProps {
  mode: "pick" | "result";
  experiment?: Experiment | null;
  trackers: Tracker[];
  entries: TrackerEntry[];
  /** island to suggest first (from an island's sheet) */
  island?: IslandId;
  /** her plan from an action point: the first choice, on that island only */
  plan?: string;
  /** the action point it came from: its count starts again when the test starts */
  from?: { trackerId: string; k: number };
  /** the link it was opened from ("What to try" under a link): the try remembers it, so the link shows it running */
  link?: string;
  /** that link's two questions, the one she says comes first first: the ideas are theirs only */
  linkIds?: string[];
  /** which answer of the link's first question the link is about (its days, for a change on those days) */
  linkFirstYes?: boolean;
  /** opened from a question's page: that question's own changes only (her note, Nov 15 2026) */
  forId?: string;
  onClose: () => void;
}

/** Picking a try, or a try's result. The free version has the first try (experiments.ts triesLocked): the next one asks
 *  about MeMap Plus first, wherever it was opened from; without it the sheet simply doesn't open. */
export const ExperimentSheet = (props: ExperimentSheetProps) => {
  const [locked, setLocked] = useState(() => props.mode === "pick" && triesLocked());
  const close = useRef(props.onClose);
  close.current = props.onClose;
  useEffect(() => {
    if (!locked) return;
    let live = true;
    void askPlus("try").then((ok) => { if (!live) return; if (ok) setLocked(false); else close.current(); });
    return () => { live = false; };
  }, [locked]);
  return locked ? null : <TrySheet {...props} />;
};

const TrySheet = ({ mode, experiment, trackers, entries, island: startIsland, plan, from, link, linkIds, linkFirstYes, forId, onClose }: ExperimentSheetProps) => {
  useScreen(`test:${mode}`);
  const { t } = useTranslation();
  const islands = useMemo(() => buildIslands(trackers, entries).filter((i) => i.trackerIds.length > 0), [trackers, entries]);
  // The stormiest island first: that's where a change can show.
  const first = startIsland ?? [...islands].sort((a, b) => b.hardDays - a.hardDays)[0]?.id;
  const [island, setIsland] = useState<IslandId | undefined>(first);
  // a plan her answers say she already does isn't picked for her (Nov 10 2026: "я же отмечал, что сплю хорошо")
  const planDoing = plan ? alreadyDoing(ideaOf(plan), trackers, entries) : null;
  const [idea, setIdea] = useState<string | null>(plan && !planDoing ? PLAN : null);
  const [own, setOwn] = useState("");
  const [started, setStarted] = useState<Experiment | null>(null);
  // "Remind me?" (board 65): on, at a time that fits the change
  const [remindOn, setRemindOn] = useState(true);
  const [remindAt, setRemindAt] = useState("09:00");
  const finishStart = async () => {
    if (started && remindOn) {
      setExperimentRemind(started.id, remindAt);
      try { const r = await requestNotificationPermissionDetailed(); if (r.granted) await scheduleNotification(getNotificationSettings()); } catch { /* never blocks */ }
    }
    track("experiment_remind", { on: remindOn, time: remindOn ? remindAt : null });
    onClose();
  };

  // a whole evening question (Nov 8 2026: "In bed by 23:00?" was no question); a plan that is a
  // weekly goal for her own question ("3 workouts a week") asks that question, with the goal
  const linkQs = (linkIds ?? []).map((id) => trackers.find((x) => x.id === id)).filter((x): x is Tracker => !!x);
  // "On days you have your period: …" and its evening question
  const scopeQ = linkQs[0];
  const scopeYes = linkFirstYes ?? (scopeQ ? scopeQ.problemWhen === "yes" : true);
  const when = scopeQ ? answerClause(t, scopeQ, scopeYes, "cause") : "";
  const lowFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
  const scopedChange = (k: string) => t("experiment.onDays", { when, change: lowFirst(t(`experiment.idea.${k}.change`)) });
  // asked only on those days, right after the question that says so (pathSteps askedAfter): the step's own question
  const scopedQ = (k: string) => t(`experiment.idea.${k}.q`);
  const source = from ? trackers.find((x) => x.id === from.trackerId) : undefined;
  const goal = idea === PLAN && source ? goalOf(source) : null;
  const scopedIdea = idea && idea.startsWith(SCOPED) ? idea.slice(SCOPED.length) : null;
  const change = idea === PLAN ? plan!.trim() : scopedIdea ? scopedChange(scopedIdea) : idea ? t(`experiment.idea.${idea}.change`) : own.trim();
  // her note (Nov 10 2026, a bedtime test asked "Did you set a reminder…?" every evening): a night step is asked the
  // next evening about last night; a plan that is just the good answer of its own question watches that question
  // (no second one); a bedtime counts back from when she gets up ("во сколько надо лечь?")
  const ideaKey = idea === PLAN ? ideaOf(plan!) : scopedIdea ?? idea;
  const night = !!ideaKey && NIGHT_IDEAS.has(ideaKey);
  // the plan or idea is just the good answer of this very question (from its plan or from its own list of ideas)
  const watchOwn = !!source && !!ideaKey && (WATCH_IDEAS[ideaKey] ?? []).includes(templateIdOf(source) ?? "");
  // or another of her questions already asks it (her note, Dec 6 2026: the try "Put the phone away an hour before bed"
  // added «Вчера телефон был убран…» beside her «Был экран за час до сна?»): the try watches that one. Not a change on a
  // link's days, which is asked only on some days.
  const watched0 = watchOwn ? source : !goal && !scopedIdea ? measuringQuestion(ideaKey, trackers) : null;
  const watch = !!watched0;
  const bedHours = ideaKey ? BED_FROM_WAKE[ideaKey] : undefined;
  const [wake, setWake] = useState("07:00");
  const startedAfterAnswers = new Date().getHours() >= EVENING_AT && answeredToday(trackers, entries);
  const question = goal && source ? cardQuestion(source) : watched0 ? cardQuestion(watched0) : idea === PLAN ? testQuestionOf(plan!) : scopedIdea ? scopedQ(scopedIdea) : idea ? t(`experiment.idea.${idea}.q`) : own.trim() ? testQuestionOf(own) : "";
  const start = async () => {
    if (!island || !change) return;
    haptics.rise();
    // its first evening is tomorrow: a morning step started in the afternoon (this morning is gone), or any step
    // started in the evening once today's answers are in (her yes, Nov 10 2026: "Walk 20 minutes" started at 21:00
    // asked about a day it couldn't be done)
    const later = !night && !watch && !goal && (startedAfterAnswers || (!!ideaKey && morningStep(ideaKey) && new Date().getHours() >= 12));
    const more = { ...(night ? { night: true } : {}), ...(later ? { later: true } : {}), ...(bedHours ? { wake } : {}) };
    // a hard question watched ("Smoked hookah?"): its "no" is the step done
    const watched = watched0 ? { same: true, watchId: watched0.id, ...(watched0.problemWhen === "yes" ? { doneWhen: false } : {}) } : null;
    const opts = goal ? { same: true, perWeek: goal } : watched ? { ...watched, ...more } : more;
    const scoped = scopedIdea && scopeQ ? { scope: { trackerId: scopeQ.id, yes: scopeYes }, askAs: question } : {};
    const x = await startExperiment(island, change, question, from?.trackerId, link ? { ...opts, link, ...scoped } : { ...opts, ...scoped });
    if (from) await countFromToday(from.trackerId, from.k);
    setRemindAt(bedHours ? beforeBed(bedtimeFrom(wake, bedHours)) : smartRemindTime(ideaKey, change));
    setStarted(x);
  };
  // what already runs on this island keeps running (Nov 8 2026), and isn't offered twice
  const runningHere = island && !started ? runningExperiments().filter((x) => x.island === island) : [];
  // the changes on the question's own topic (from a plan), or for what is hardest on the island lately (Nov 9 2026)
  // ideas two people do together are off while a partner-harm card is lit (Nov 9 2026)
  // under a link: the first question's own changes always count (the link is about the days she does it: "no coffee after
  // 2 pm" is the try even if most days have none), the other's unless she already does them; not one already running
  const linkPool = !plan && linkQs.length ? (() => {
    const running = busyIdeas(), harm = homeHarmLit(trackers, entries);
    // a link from a partner shouting or saying hurtful things: no "on those days, walk 20 minutes" (it read as making it hers
    // to fix); only her own words, and the support those questions have
    if (HOME_HARM_IDS.has(templateIdOf(linkQs[0]) ?? "")) return [];
    // something she can change (a library question with its own changes): those changes, the link's own try
    const cause = ideasOfQuestion(linkQs[0], harm).filter((k) => !running.has(k));
    if (cause.length) return cause.slice(0, 4);
    // a state (a period, a hard day, her own question): the second's changes on the first's days (her note, Nov 15 2026)
    // a daily habit makes no sense "on such days" ("…: get up at the same time every day", the audit, Nov 16 2026)
    const daily = (k: string) => /every day|each day|daily|every (morning|evening|night)/i.test(i18n.t(`experiment.idea.${k}.change`, { lng: "en" }));
    return linkQs[1] ? ideasOfQuestion(linkQs[1], harm).filter((k) => !running.has(k) && !daily(k)).slice(0, 4).map((k) => SCOPED + k) : [];
  })() : null;
  // from a question's page: its own changes (a library question); her own question has none ready
  const forQ = forId ? trackers.find((x) => x.id === forId) : undefined;
  const forPool = forQ && !plan && !linkPool ? ideasOfQuestion(forQ, homeHarmLit(trackers, entries)) : null;
  const pool = plan ? (source ? ideasForQuestion(source, homeHarmLit(trackers, entries)) : island ? ideasFor(island) : [])
    : linkPool ?? forPool ?? (island ? ideasForIsland(island, trackers, entries) : []);
  const planIdea = plan ? ideaOf(plan) : null;
  const busy = busyIdeas();
  // never a change her own answers say she already does (alreadyDoing.ts)
  const choices = [...(plan ? [PLAN] : []), ...(linkPool ?? pool.filter((k) => k !== planIdea && !busy.has(k) && !alreadyDoing(k, trackers, entries)))];
  // an island's idea: the question there it is for (her note, Nov 15 2026: «не хватает, к чему я это делаю»)
  const forLine = (k: string): string | null => {
    if (k === PLAN || k.startsWith(SCOPED) || linkPool || forPool || plan || !island) return null;
    const tr = ideaTarget(k, island, trackers, entries);
    return tr ? t("experiment.forWhat", { what: cap(answerPhrase(t, tr, tr.problemWhen === "yes")) }) : null;
  };
  // the running tries on top: what each is for, as What helps says it
  const nowFor = useMemo(() => tryFromLines(t, runningHere, trackers, entries), [runningHere.map((x) => x.id).join(","), trackers, entries, t]); // eslint-disable-line react-hooks/exhaustive-deps
  const label = (k: string) => (k === PLAN ? testNameOf(plan!) : k.startsWith(SCOPED) ? scopedChange(k.slice(SCOPED.length)) : t(`experiment.idea.${k}.change`));
  // picking a try is What helps, wherever it was opened from (her note, Nov 14 2026: «когда ты из связи переходишь к
  // действию… видно где-то в заголовках… все действия реально делаем там, где они подразумеваются»), and it says
  // where it came from: a link or a When to act card
  const fromLine = useMemo(() => (mode === "pick" && (link || from) ? tryFromLines(t, [{ id: "pick", island: "", trackerId: "", change: "", start: "", link, from: from?.trackerId } as Experiment], trackers, entries).get("pick") ?? null : null), [mode, link, from, trackers, entries, t]);

  const result = useMemo(() => (mode === "result" && experiment ? experimentResult(experiment, trackers, entries) : null), [mode, experiment, trackers, entries]);
  const fromHome = (() => { const fr = trackers.find((x) => x.id === experiment?.from); return !!fr && HOME_HARM_IDS.has(templateIdOf(fr) ?? ""); })();
  // The result screen: a garden grew.
  useEffect(() => { if (result) { haptics.sparkle(); playSparkle(); } }, [result]);
  const finish = async (keep: boolean) => {
    if (!experiment) return;
    haptics.success();
    if (result) track("experiment_finished", { kept: keep, verdict: verdictOf(result), goal: !!experiment.same, did: result.did, overlap: overlapping(experiment).length > 0 });
    await finishExperiment(experiment.id, keep);
    // the reminder goes on, or stops, right away
    try { await scheduleNotification(getNotificationSettings()); } catch { /* next start */ }
    onClose();
    // a try that helped: Apple's rating window may come now (appRating gates it)
    if (result && verdictOf(result) === "better") window.setTimeout(() => { void maybeRequestRating("try"); }, 900);
  };

  return createPortal(
    <div role="dialog" aria-modal="true" className="bleed-x fixed inset-0 z-[70] flex flex-col bg-background animate-fade-in">
      <div className="flex justify-end px-3 pt-[max(env(safe-area-inset-top),12px)]">
        <button type="button" onClick={onClose} aria-label={t("common.close")} className="flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground">
          <X className="h-6 w-6" />
        </button>
      </div>
      <div className="flex flex-1 flex-col overflow-y-auto px-6 pb-10">
        {mode === "pick" ? (
          <p data-pick-head className="flex items-center gap-1.5 text-ms-small font-extrabold uppercase tracking-[0.08em] text-[hsl(var(--coin-teal))]">
            <Sprout className="h-4 w-4" strokeWidth={2.6} />{t("world4.whatHelps")}
          </p>
        ) : (
          <p className="flex items-center gap-1.5 text-ms-small font-extrabold uppercase tracking-[0.08em] text-muted-foreground">
            <FlaskConical className="h-4 w-4 text-[hsl(var(--coin-teal))]" strokeWidth={2.4} />{t("experiment.eyebrow")}
          </p>
        )}
        {mode === "pick" && !started && fromLine && <p data-pick-from className="mt-1 text-ms-main font-semibold leading-snug text-muted-foreground">{fromLine}</p>}
        {mode === "pick" && !started && !fromLine && forQ && <p data-pick-for className="mt-1 text-ms-main font-semibold leading-snug text-muted-foreground">{t("experiment.forWhat", { what: cap(answerPhrase(t, forQ, forQ.problemWhen === "yes")) })}</p>}

        {mode === "pick" && !started && (
          <>
            {/* what she is already trying here, on top and plain (her note, Nov 15 2026: it was a grey note at the bottom) */}
            {runningHere.length > 0 && (
              <div data-now-trying className="mt-3">
                <p className="text-ms-small font-extrabold uppercase tracking-[0.08em] text-muted-foreground">{t("experiment.nowTrying")}</p>
                <div className="mt-2 space-y-2">
                  {runningHere.map((x) => (
                    <button key={x.id} type="button" onClick={() => { haptics.tap(); onClose(); window.setTimeout(() => window.dispatchEvent(new CustomEvent("memap-open-helps", { detail: { id: x.id } })), 250); }}
                      className="flex w-full items-center gap-3 rounded-[20px] bg-[hsl(var(--coin-teal)/0.1)] px-4 py-3 text-left">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[hsl(var(--coin-teal))] text-white"><FlaskConical className="h-5 w-5" strokeWidth={2.4} /></span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-ms-main font-bold leading-snug">{testNameOf(x.change)}</span>
                        {nowFor.get(x.id) && <span className="block text-ms-small font-semibold text-muted-foreground">{nowFor.get(x.id)}</span>}
                        <span className="block text-ms-small font-semibold text-muted-foreground">{tryDayLine(t, x)}</span>
                      </span>
                      <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" strokeWidth={2.4} />
                    </button>
                  ))}
                </div>
              </div>
            )}
            <p className={cn("text-ms-title font-bold leading-tight tracking-tight", runningHere.length > 0 ? "mt-5" : "mt-2")}>{runningHere.length > 0 ? t("experiment.somethingElse") : t("experiment.ask", { count: EXPERIMENT_DAYS })}</p>
            {/* Which island (from an action point: that question's island only). shrink-0: a scroll row in a scrolling column
                gave way to a long idea list and folded to nothing (r200) */}
            <div className="-mx-6 mt-5 flex shrink-0 gap-2 overflow-x-auto px-6 scrollbar-hide">
              {islands.filter((isl) => (!plan && !forQ) || isl.id === island).map((isl) => (
                <button key={isl.id} type="button" disabled={!!plan} onClick={() => { haptics.tap(); setIsland(isl.id); setIdea(null); }} aria-pressed={island === isl.id}
                  className={cn("chip has-icon", island === isl.id && "is-on")}>
                  <img src={mapPic("icon_" + isl.def.icon)} alt="" width={28} height={28} />
                  {islandName(t, isl.id)}
                </button>
              ))}
            </div>
            {/* Which change */}
            {island && (
              <div className="mt-4 flex flex-col gap-3">
                {/* an island's ideas under the question each is for, said plainly (her note, Nov 15 2026: the grey "For:" line under
                    each was not seen) */}
                {[...choices].sort((a, b) => { const fa = forLine(a), fb = forLine(b); return fa === fb ? 0 : choices.findIndex((x) => forLine(x) === fa) - choices.findIndex((x) => forLine(x) === fb); }).map((k, i, list) => {
                  const on = idea === k;
                  const head = forLine(k), newHead = !!head && (i === 0 || forLine(list[i - 1]) !== head);
                  return (
                    <div key={k} className="contents">
                    {newHead && <p data-idea-for className={cn("-mb-1 px-1 text-ms-main font-bold text-[hsl(var(--coin-teal))]", i > 0 && "pt-2")}>{head}</p>}
                    <button type="button" onClick={() => { haptics.tap(); setIdea(k); setOwn(""); }} aria-pressed={on}
                      className={cn("surface flex min-h-14 w-full items-center gap-3 rounded-[16px] px-5 py-3 text-left text-ms-main outline-none transition-shadow duration-150 active:scale-[0.99]", on ? "pick-on font-bold" : "font-semibold")}>
                      <span className="min-w-0 flex-1">{label(k)}{k === PLAN && planDoing && <span data-already className="mt-0.5 block text-ms-small font-semibold text-muted-foreground">{t("rules.alreadyDoing", { k: planDoing.k, count: planDoing.n })}</span>}</span>
                      <span aria-hidden="true" className={cn("tick", on && "is-on")}>
                        {on && <Check className="h-4 w-4" strokeWidth={3} />}
                      </span>
                    </button>
                    </div>
                  );
                })}
                {choices.length === 0 && <p data-no-more className="px-1 text-ms-main font-semibold leading-snug text-muted-foreground">{t(forQ ? "experiment.noIdeasFor" : "experiment.noMoreIdeas")}</p>}
                <input value={own} onChange={(e) => { setOwn(e.target.value); setIdea(null); }} placeholder={t("experiment.own")} maxLength={60}
                  className={cn("h-14 w-full rounded-[16px] border border-foreground/[0.14] bg-foreground/[0.04] px-5 text-ms-main outline-none", own.trim() && "pick-on")} />
              </div>
            )}
            <div className="mt-auto pt-8">
              {question ? (
                // what MeMap will ask every evening (a change on a link's days: only on those days), before it starts
                <div className="mb-4 text-center">
                  <KindTag kind="question" extra={t((scopedIdea && scopeQ) || periodIdea(ideaKey) ? "kind.onThoseDays" : night && !watch ? "kind.nextEvening" : !watch && !goal && startedAfterAnswers ? "kind.fromTomorrow" : "kind.everyEvening")} className="justify-center" />
                  <p className="mt-0.5 text-ms-main font-bold leading-snug">{question}</p>
                  {goal && <p className="mt-1 text-ms-main font-bold text-[hsl(var(--coin-teal))]">{t("experiment.goal", { count: goal })}</p>}
                  {bedHours && (
                    <div data-wake className="surface mx-auto mt-4 flex w-full max-w-sm items-center gap-3 rounded-[18px] px-4 py-3 text-left">
                      <span className="min-w-0 flex-1 text-ms-main font-bold">{t("experiment.wakeAsk")}</span>
                      <input type="time" value={wake} onChange={(e) => setWake(e.target.value || "07:00")} aria-label={t("experiment.wakeAsk")}
                        className="h-10 w-[124px] rounded-[12px] bg-foreground/[0.05] px-2 text-center text-ms-main font-bold tabular-nums outline-none" />
                    </div>
                  )}
                  {bedHours && <p data-bed-at className="mt-2 text-ms-main font-bold text-[hsl(var(--coin-teal))]">{t("experiment.bedAt", { time: clockTime(bedtimeFrom(wake, bedHours)), hours: bedHours })}</p>}
                </div>
              ) : (
                <p className="mb-3 text-center text-ms-main font-medium text-muted-foreground">{t("experiment.how")}</p>
              )}
              <Pressable tone="teal" haptic="none" onClick={start} disabled={!island || !change} className="h-[58px] w-full rounded-2xl" faceClassName="text-ms-main font-extrabold uppercase tracking-[0.06em]">
                {t("experiment.start")}
              </Pressable>
            </div>
          </>
        )}

        {mode === "pick" && started && (
          <div className="flex flex-1 flex-col items-center justify-center text-center animate-fade-in">
            {/* the island as it looks on her Map now (not the old flat picture) */}
            <span aria-hidden="true" className="block w-[180px]">
              <img className="art-day block w-full" src={art(artOf(started.island as IslandId, islandEvenings(trackers, entries).get(started.island as IslandId) ?? 0), false)} alt="" />
              <img className="art-night block w-full" src={art(artOf(started.island as IslandId, islandEvenings(trackers, entries).get(started.island as IslandId) ?? 0), true)} alt="" />
            </span>
            <p className="mt-4 text-ms-title font-bold leading-tight tracking-tight">{t("experiment.started")}</p>
            <p className="mt-2 text-ms-main font-medium text-muted-foreground">{periodTry(started) ? t("period.startedLine") : t("experiment.startedLine", { island: islandName(t, started.island as IslandId), count: EXPERIMENT_DAYS })}</p>
            {/* Remind me? (board 65): a time that fits the change; one kind line a day */}
            <div className="surface mt-6 flex w-full max-w-sm items-center gap-3 rounded-[18px] px-4 py-3 text-left">
              <Bell className="h-5 w-5 shrink-0 text-[hsl(var(--coin-teal))]" strokeWidth={2.4} />
              <span className="min-w-0 flex-1 text-ms-main font-bold leading-snug">{t(scopeOf(started) ? "period.remindThen" : "experiment.remindMe")}</span>
              <input type="time" value={remindAt} disabled={!remindOn} onChange={(e) => setRemindAt(e.target.value || "09:00")} aria-label={t("experiment.remindMe")}
                className="h-10 w-[124px] rounded-[12px] bg-foreground/[0.05] px-2 text-center text-ms-main font-bold tabular-nums outline-none disabled:opacity-40" />
              <button type="button" role="switch" aria-checked={remindOn} aria-label={t("experiment.remindMe")} onClick={() => { haptics.tap(); setRemindOn((v) => !v); }}
                className={`relative h-[30px] w-[50px] shrink-0 rounded-full transition-colors ${remindOn ? "bg-[hsl(var(--coin-teal))]" : "bg-foreground/20"}`}>
                <span className={`absolute top-[3px] h-6 w-6 rounded-full bg-white transition-all ${remindOn ? "left-[23px]" : "left-[3px]"}`} />
              </button>
            </div>
            <Pressable tone="teal" haptic="none" onClick={() => void finishStart()} className="mt-6 h-[58px] w-full max-w-sm rounded-2xl" faceClassName="text-ms-main font-extrabold uppercase tracking-[0.06em]">
              {t("path.continue")}
            </Pressable>
          </div>
        )}

        {mode === "result" && experiment && result && (
          <>
            <KindTag kind="task" className="mt-3" />
            <p className="mt-0.5 text-ms-title font-bold leading-tight tracking-tight">{testNameOf(experiment.change)}</p>
            {/* a weekly goal: each week, and praise when it was met (Nov 8 2026); else the days, all 14 praised */}
            {experiment.perWeek && result.weeks ? (
              <>
                <p className="mt-1 text-ms-main font-medium text-muted-foreground">{t("experiment.weeksLine", { a: result.weeks[0], b: result.weeks[1], n: experiment.perWeek })}</p>
                {result.weeks.filter((k) => k >= experiment.perWeek!).length > 0 && (
                  <p className="mt-1 text-ms-main font-bold" style={{ color: "hsl(var(--balanced))" }}>{t(result.weeks.every((k) => k >= experiment.perWeek!) ? "experiment.goalBoth" : "experiment.goalOne")}</p>
                )}
              </>
            ) : (
              <p className="mt-1 text-ms-main font-medium text-muted-foreground">
                {result.did === tryDays(experiment) ? t("experiment.didAll", { count: tryDays(experiment) }) : t("experiment.didDays", { k: result.did, count: tryDays(experiment) })}
                {/* praise for the effort, never for the result (her pick A, Nov 11 2026) */}
                {result.did < tryDays(experiment) && praiseFor(t, result.did) && <>. <span data-praise className="praise-text font-bold">{praiseFor(t, result.did)}</span></>}
              </p>
            )}
            <div className="surface mt-5 rounded-[22px] px-5 py-4">
              <KindTag kind="finding" />
              {/* one human line first (her note, Nov 11 2026: "кажется прогулки помогают, вы стали меньше ссориться"),
                  its count under it; never "better / worse with it" about a partner shouting (Nov 9 2026) */}
              {(() => {
                const w = resultWords(t, experiment, result, trackers);
                return (
                  <>
                    {!fromHome && <p data-result-head className={w.human ? "mt-1.5 text-ms-lead font-bold leading-snug" : "mt-1.5 text-ms-lead font-bold leading-snug text-[hsl(var(--coin-teal))]"}>{w.head}</p>}
                    {!fromHome && w.count && <p data-result-count className="mt-1 text-ms-small font-semibold leading-snug text-muted-foreground">{w.count}</p>}
                    {(fromHome || !w.human) && w.most && <p data-result-most className="mt-2 text-ms-main font-semibold leading-snug">{w.most}</p>}
                  </>
                );
              })()}
              <div className="mt-3 border-t border-foreground/[0.07] pt-3">
                <p className="text-ms-small font-semibold text-muted-foreground">{t("experiment.hardOn", { island: islandName(t, experiment.island as IslandId) })}</p>
                {comparedBy(result) === "before" ? (
                  <>
                    <p className="mt-1 text-ms-main font-bold leading-snug">{t("experiment.duringIt", { k: result.during[0], count: result.during[1] })}</p>
                    <p className="mt-0.5 text-ms-main font-semibold leading-snug text-muted-foreground">{t("experiment.beforeIt", { k: result.before[0], count: result.before[1] })}</p>
                  </>
                ) : (
                  <>
                    <p className="mt-1 text-ms-main font-bold leading-snug">{t("experiment.withIt", { k: result.withChange[0], count: result.withChange[1] })}</p>
                    <p className="mt-0.5 text-ms-main font-semibold leading-snug text-muted-foreground">{t("experiment.withoutIt", { k: result.without[0], count: result.without[1] })}</p>
                  </>
                )}
              </div>
              {/* other changes at the same time: their effects mix into this one (Nov 8 2026) */}
              {experiment && overlapping(experiment).length > 0 && (
                <p className="mt-1.5 text-ms-small font-semibold leading-snug text-muted-foreground">{t("experiment.overlap", { list: overlapping(experiment).map((x) => quotedTestName(x.change)).join(", ") })}</p>
              )}
            </div>
            <div className="mt-5 flex items-center gap-4">
              <img src={mapPic("orange_tree")} alt="" width={64} height={56} className="object-contain" />
              <p className="text-ms-main font-semibold leading-snug">{t("experiment.garden", { island: islandName(t, experiment.island as IslandId) })}</p>
            </div>
            {/* "Keep going like this?" (her note, Nov 8 2026): yes keeps the question and the reminder;
                a test looked at again later only shows its result */}
            {!experiment.reviewed && <div className="mt-auto pt-8">
              <p className="text-ms-lead font-bold leading-tight">{t("experiment.keepAsk")}</p>
              <p className="mt-1 text-ms-main font-semibold leading-snug text-muted-foreground">
                {experiment.perWeek
                  ? t(experiment.remind ? "experiment.keepGoalLine" : "experiment.keepGoalLineNoRemind", { n: experiment.perWeek, time: experiment.remind })
                  : periodTry(experiment) ? t("period.keepLine")
                  : t(experiment.remind ? "experiment.keepLine" : "experiment.keepLineNoRemind", { time: experiment.remind })}
              </p>
              <Pressable tone="teal" haptic="none" onClick={() => finish(true)} className="mt-4 h-[58px] w-full rounded-2xl" faceClassName="text-ms-main font-extrabold uppercase tracking-[0.06em]">
                {t("experiment.keepYes")}
              </Pressable>
              <button type="button" onClick={() => finish(false)} className="mt-1 h-12 w-full text-ms-main font-semibold text-muted-foreground">{t("experiment.keepNo")}</button>
            </div>}
          </>
        )}
      </div>
    </div>,
    document.body,
  );
};
