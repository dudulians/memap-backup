// The early finding on the screen (src/lib/earlyFinding.ts): on the Done card the day it is found, and in Links until
// the first link. The sentence first, its days as dots under it, then one line on when it can be checked. With a single
// question nothing can ever be compared, so the card offers related questions to add, one tap each.
import { addTemplates } from "@/lib/freeVersion";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Check, Lightbulb, Plus, Repeat2 } from "lucide-react";
import type { Tracker, TrackerEntry } from "@/types/tracker";
import { answerPhrase, cap } from "@/lib/answerPhrases";
import { templateQuestion } from "@/lib/cardText";
import { formatDate } from "@/lib/dateFormat";
import { FINDING_AT, findingsForLinks, findingStatus, findingText, goalText, markFindingShown, type EarlyFinding, type NextGoal } from "@/lib/earlyFinding";
import { haptics } from "@/lib/haptics";
import { suspectsFor } from "@/lib/hunches";
import { isHardAnswer, isNeutralQuestion } from "@/lib/islands";
import { trackerLookup } from "@/lib/linkText";
import { activeQuestions } from "@/lib/pathSteps";
import { track } from "@/lib/analytics";
import { cn } from "@/lib/utils";
import { PAIR_A, PAIR_B } from "./LinkParts";

/** The answered days as dots over their weekdays; a pair stands in two rows, so days with both read at a glance. */
const DayDots = ({ dates, rows }: { dates: string[]; rows: { on: boolean[]; color: string; label?: string }[] }) => {
  const { i18n } = useTranslation();
  const n = dates.length;
  const day = (iso: string) => { const w = cap(formatDate(new Date(`${iso}T00:00:00`), i18n.language, { weekday: "short" }).replace(".", "")); return n > 7 ? w.slice(0, 2) : w; };
  // the first dot stands under the first letter of the sentence, not half a column in (narrow columns: less to take back)
  const grid = { gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))`, maxWidth: n * 52, marginLeft: n > 7 ? `calc(9px - min(100% / ${n}, 52px) / 2)` : -10 };
  return (
    <div data-early-days className="mt-3.5">
      {rows.map((r, i) => (
        <div key={i} className={cn(i > 0 && "mt-2.5")}>
          {r.label && <p className="mb-1.5 text-ms-small font-semibold text-muted-foreground">{r.label}</p>}
          <div className="grid" style={grid}>
            {r.on.map((v, d) => <span key={d} className="flex justify-center"><i className="block h-4 w-4 rounded-full" style={{ background: v ? r.color : "hsl(var(--foreground) / 0.12)" }} /></span>)}
          </div>
        </div>
      ))}
      {/* eleven days or more on the narrowest phones (320 px): one letter a day, two ran together */}
      <div className="mt-1.5 grid" style={grid} aria-hidden="true">
        {dates.map((x) => <span key={x} className="text-center text-ms-small font-semibold text-muted-foreground">{n > 10 ? <>{day(x).slice(0, 1)}<span className="max-[359px]:hidden">{day(x).slice(1)}</span></> : day(x)}</span>)}
      </div>
    </div>
  );
};

export const EarlyFindingCard = ({ f, trackers, answeredDays }: { f: EarlyFinding; trackers: Tracker[]; answeredDays: number }) => {
  const { t } = useTranslation();
  const of = trackerLookup(trackers);
  const main = of(f.kind === "count" ? f.id : f.target);
  // decided once: adding a question must not take the list away under the finger
  const [alone] = useState(() => activeQuestions(trackers).length < 2);
  const offers = useMemo(() => (alone && main ? suspectsFor(main, trackers).flatMap((s) => (s.kind === "template" ? [s.template] : [])).slice(0, 3) : []), [alone, main]); // eslint-disable-line react-hooks/exhaustive-deps
  const [added, setAdded] = useState<string[]>([]);
  if (!main) return null;
  const Icon = f.kind === "count" ? Repeat2 : Lightbulb;
  const color = (x: Tracker, yes: boolean) => (isNeutralQuestion(x) ? "hsl(var(--data-a))" : isHardAnswer(x, yes) ? "hsl(var(--strong))" : "hsl(var(--balanced))");
  const second = f.kind === "guess" ? of(f.suspect) : undefined;
  return (
    <div data-early-finding={f.kind} className="surface w-full rounded-[22px] px-[18px] pb-4 pt-3.5 text-left">
      <p className="flex min-h-6 items-center gap-2 text-ms-small font-extrabold uppercase leading-snug tracking-[0.08em] text-[hsl(var(--coin-teal))]">
        <span aria-hidden="true" className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[hsl(var(--coin-teal)/0.14)]"><Icon className="h-3.5 w-3.5" strokeWidth={2.6} /></span>
        {t(f.kind === "count" ? "early.kicker" : "early.kickerGuess")}
      </p>
      <p data-early-text className="mt-2 text-balance text-ms-lead font-bold leading-snug tracking-tight">{findingText(t, f, of)}</p>
      {f.kind === "count"
        ? <DayDots dates={f.days.map((d) => d.date)} rows={[{ on: f.days.map((d) => d.on), color: color(main, f.yes) }]} />
        : second && <DayDots dates={f.days.map((d) => d.date)} rows={[
            { on: f.days.map((d) => d.target), color: `hsl(${PAIR_B})`, label: cap(answerPhrase(t, main, f.targetYes)) },
            { on: f.days.map((d) => d.suspect), color: `hsl(${PAIR_A})`, label: cap(f.dayBefore ? t("early.dayBefore", { what: answerPhrase(t, second, f.suspectYes) }) : answerPhrase(t, second, f.suspectYes)) },
          ]} />}
      <p data-early-status className="mt-3 text-pretty text-ms-small font-semibold leading-snug text-muted-foreground">{offers.length > 0 ? t("early.addOne") : findingStatus(t, f, answeredDays)}</p>
      {offers.length > 0 && (
        <div className="mt-2.5 space-y-3">
          {offers.map((tpl) => {
            const on = added.includes(tpl.id);
            return (
              <button key={tpl.id} type="button" data-early-add={tpl.id} disabled={on}
                onClick={async () => { if (!(await addTemplates([tpl.id]))) return; haptics.success(); setAdded((a) => [...a, tpl.id]); track("tracker_added", { source: "early_finding" }); window.dispatchEvent(new Event("memap-settings-changed")); }}
                className={cn("surface flex min-h-12 w-full items-center gap-3 rounded-2xl px-4 py-2.5 text-left", on && "pick-on")}>
                <span className="min-w-0 flex-1 text-ms-main font-semibold leading-snug">{templateQuestion(tpl)}</span>
                {on ? <Check className="h-5 w-5 shrink-0 text-[hsl(var(--coin-teal))]" strokeWidth={3} /> : <Plus className="h-5 w-5 shrink-0 text-[hsl(var(--coin-teal))]" strokeWidth={2.8} />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

/** In Links, until the first link: what was found so far, kept where the links will be. */
export const EarlyInLinks = ({ trackers, entries, answeredDays }: { trackers: Tracker[]; entries: TrackerEntry[]; answeredDays: number }) => {
  const found = useMemo(() => findingsForLinks(trackers, entries), [trackers, entries]);
  useEffect(() => { found.forEach((f) => markFindingShown(f, "links", answeredDays)); }, [found, answeredDays]);
  return <>{found.map((f) => <EarlyFindingCard key={f.kind} f={f} trackers={trackers} answeredDays={answeredDays} />)}</>;
};

/** What comes next, on the Done card: "First finding in 2 days" with its three days, then "First links in about 6
 *  evenings". */
export const GoalLine = ({ goal, className }: { goal: NextGoal; className?: string }) => {
  const { t } = useTranslation();
  return (
    <div data-early-goal={goal.kind} className={cn("flex flex-col items-center gap-2", className)}>
      {goal.kind === "finding" && (
        <span className="flex gap-2" aria-hidden="true">
          {Array.from({ length: FINDING_AT }, (_, i) => <i key={i} className="block h-4 w-4 rounded-full" style={{ background: i < goal.days ? "hsl(var(--coin-teal))" : "hsl(var(--foreground) / 0.12)" }} />)}
        </span>
      )}
      <p className="text-ms-main font-bold leading-snug">{goalText(t, goal)}</p>
    </div>
  );
};
