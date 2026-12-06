// Questions that mean nearly the same (her decision, Nov 14 2026, after the first-days walk: the hunch offered
// "Feeling drained · new question" beside "Drained after work", Worth watching suggested "Were you exhausted most of
// the day?" to someone asked about being drained after work every evening, and onboarding ticked "Did you drink any
// alcohol?" under her own "Had a glass of wine in the evening?").
// Rule: when one of a group is asked, the app does not offer another as new. A question she typed is read only by a
// few plain words (no AI): it unticks or holds back the library questions those words clearly name. Kept small on
// purpose: only pairs that a person would call the same question.
// A try's own question counts too (her note, Dec 6 2026: «Был убран телефон за час до сна?» and «Был экран за час до
// сна?» in two places — the sleep tip offered the second while the try "Put the phone away an hour before bed" asked
// the first): a try of a ready change covers the library questions that measure it (IDEA_MEASURES).
import type { Tracker } from "@/types/tracker";
import { templateIdOf } from "./answerPhrases";
import { COVERED_BY, isCovered } from "./bodyTemplates";
import { IDEA_MEASURES } from "./alreadyDoing";
import { ideaOf } from "./testWords";

const GROUPS: string[][] = [
  ["felt-fatigued", "burned-out-after-work", "had-energy"],
  ["drank-alcohol", "alcohol-3-plus"],
  ["smoked", "smoked-hookah"],
  ["felt-angry", "calm-day"],
  ["studied-language", "studied-local-language"],
  ["thought-about-leaving", "thought-divorce"],
  ["cooked-myself", "ordered-delivery"],
  ["compared-on-social", "envied-on-social"],
];

// the start and end of a Russian word (\b does not see Cyrillic)
const RU_A = "(?:^|[^а-яё])", RU_Z = "(?=[^а-яё]|$)";
const PHONE = `\\b(phones?|screens?|scroll(ing)?)\\b|телефон|смартфон|экран`;
const BED = `\\b(bed|bedtime|sleep)\\b|${RU_A}(сна|сну|сне|сном|спать|кроват[ьи]|постел[ьи])${RU_Z}`;
/** [the words, the library questions they name, words that mean it is about someone else (a child's screens)] */
const OWN_WORDS: [RegExp, string[], RegExp?][] = [
  [new RegExp(`\\b(wine|beer|vodka|whisk(e)?y|alcohol|cocktails?|tipsy|hangover)\\b|${RU_A}(вин[оаеуы]|пив[оаеу]|водк[аиеуой]|алкогол[ьяюе]|коктейл[ьяеи]|похмель[ея])${RU_Z}|бокал`, "i"), ["drank-alcohol", "alcohol-3-plus"]],
  [new RegExp(`\\b(coffee|espresso|latte|cappuccino|caffeine)\\b|кофе|кофеин|эспрессо|латте|капучино`, "i"), ["coffee-late", "caffeine-4-plus"]],
  [new RegExp(`\\b(smok(e|ed|ing)|cigarettes?|vap(e|ed|ing)|hookah|shisha)\\b|сигарет|вейп|кальян|${RU_A}кур(ил|ила|ю|ит|ение)`, "i"), ["smoked", "smoked-hookah"]],
  // a phone or a screen before sleep (Dec 6 2026), not a child's
  [new RegExp(`(${PHONE})[^]{0,40}(${BED})|(${BED})[^]{0,40}(${PHONE})`, "i"), ["screens-before-bed"], /\b(kids?|child(ren)?|son|daughter)\b|дет[иейь]|ребён|ребен|сын|доч/i],
];

/** The other questions of a library question's group. */
export const twinsOf = (id: string): string[] => GROUPS.find((g) => g.includes(id))?.filter((x) => x !== id) ?? [];

/** Library questions her own words clearly name ("a glass of wine" → the alcohol questions). */
export const namedBy = (text: string): Set<string> => {
  const out = new Set<string>();
  for (const [re, ids, not] of OWN_WORDS) if (re.test(text) && !not?.test(text)) for (const id of ids) out.add(id);
  return out;
};

/** A try's own question (its title is the change, "Put the phone away an hour before bed") → the library questions
 *  that ask the same ("Screens before bed?"). A change on a link's days ("On days …: …") asks only some days: none. */
export const measuredByTry = (tr: Tracker): string[] => {
  if (!tr.id.endsWith("-test")) return [];
  const k = ideaOf(tr.title);
  return k ? IDEA_MEASURES[k] ?? [] : [];
};

/** Library questions her active questions already cover: the twins of the library ones she asks, the ones her own
 *  questions' words name, and the ones a running try's question asks. The questions she asks themselves are not in it
 *  (callers skip those already). */
export const coveredIds = (trackers: Tracker[]): Set<string> => {
  const out = new Set<string>();
  for (const tr of trackers) {
    if (tr.archived) continue;
    const id = templateIdOf(tr);
    if (id) { for (const x of twinsOf(id)) out.add(x); continue; }
    for (const x of measuredByTry(tr)) out.add(x);
    for (const x of namedBy(`${tr.title} ${tr.questionText ?? ""}`)) out.add(x);
  }
  return out;
};

/** The one check for every place that offers a library question as new (Dec 6 2026; before it each place had its own
 *  and most saw only an exact copy): the questions she asks, their near-copies, the ones her own words or a try's
 *  question already ask, and the ones asked inside another (COVERED_BY: "PMS signs" asks about sore breasts). */
export const askedIds = (trackers: Tracker[]): Set<string> => {
  const have = new Set(trackers.filter((tr) => !tr.archived).map(templateIdOf).filter((x): x is string => !!x));
  const out = new Set([...have, ...coveredIds(trackers)]);
  for (const id of Object.keys(COVERED_BY)) if (isCovered(id, have)) out.add(id);
  return out;
};
