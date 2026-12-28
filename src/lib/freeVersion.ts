/**
 * What the free version of MeMap holds in numbers and words (her decisions, Dec 25 2026: "отчеты врапы тоже платно
 * будет", "может еще количество вопросов ограничить?"). Who is on it: isFree() in src/lib/plus.ts.
 *
 * - FREE_QUESTIONS questions asked in Today. Nothing already added is ever taken away: whoever picked more in
 *   onboarding or added more in the free month keeps them all, only a new one asks for Plus. A try's own question and
 *   the "Undo" line are never counted. Onboarding is not limited: it comes before the offer.
 * - the week's step on the path stays, with what grew and the next mission; its report is in Plus, so the step is
 *   called "Week 2" there, not "Week 2 report".
 */
import type { TFunction } from "i18next";
import type { Tracker } from "@/types/tracker";
import i18n from "./i18n";
import { getTrackers } from "./storage";
import { ensureTemplates, trackerOfTemplate } from "./doors";
import { isTestQuestion } from "./islands";
import { withoutMarked } from "./periodMark";
import { askPlus, isFree } from "./plus";

export const FREE_QUESTIONS = 5;

/** The questions that count: asked now, a try's own question aside. */
export const askedNow = (trackers: Tracker[]) => withoutMarked(trackers).filter((tr) => !tr.archived && !isTestQuestion(tr)).length;

/** What the free version says when a new question doesn't fit. */
export const questionsLine = (have: number): string => {
  const t = i18n.t.bind(i18n);
  if (have > FREE_QUESTIONS) return t("plus.questionsOver", { count: FREE_QUESTIONS });
  if (have === FREE_QUESTIONS) return t("plus.questionsFull", { count: FREE_QUESTIONS });
  return t("plus.questionsLeft", { count: FREE_QUESTIONS - have, free: FREE_QUESTIONS });
};

/** Is there room for `n` more questions? In the free version past the limit it opens the Plus screen; true = go on. */
export const roomForQuestions = async (n = 1): Promise<boolean> => {
  if (!isFree() || n <= 0) return true;
  const have = askedNow(await getTrackers());
  if (have + n <= FREE_QUESTIONS) return true;
  return askPlus("questions", questionsLine(have));
};

/** Library questions added by a tap: their ids, or null when there was no room and Plus was not taken. */
export const addTemplates = async (ids: string[]): Promise<string[] | null> => {
  const all = await getTrackers();
  const fresh = [...new Set(ids)].filter((id) => trackerOfTemplate(all, id)?.archived !== false).length;
  return (await roomForQuestions(fresh)) ? ensureTemplates(ids) : null;
};

/** The week's step: "Week 2 report" with Plus, "Week 2" in the free version. */
export const weekWord = (t: TFunction, key: string, opts?: Record<string, unknown>): string => t(isFree() ? `${key}Free` : key, opts);
