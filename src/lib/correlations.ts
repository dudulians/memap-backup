// The links between two answers. What may be called a link is decided in linkProof.ts (Dec 24 2026): one that chance
// alone would hardly ever give, with every compared pair and every evening counted. Here:
//   1. Which pairs are compared: active questions, no sensitive ones unless opted in, nothing true by nature.
//   2. Lag: the same day, "A on day N, B on day N+1", and the reverse; the strongest proved one is told.
//   3. Semantic flag — `isExpected` true if the pair is in our curated RELATED_QUESTIONS knowledge graph.
//   4. Raw counts + risk ratio — the result carries the actual numbers ("12 days with X, 9 had Y; 18 without X, 2 had
//      Y") so the UI can show evidence instead of an abstract score.
//
// All math is done locally over the user's stored entries — no
// external service, no analytics, no data leaves the device.

import { MARKER_TEMPLATE_IDS } from "./researchTemplates";
import { Tracker, TrackerEntry } from "@/types/tracker";
import { RELATED_QUESTIONS, matchTemplateIdByTitle } from "./relatedQuestions";
import { LIFE_STREAMS } from "./lifeStreams";
import { isNaturalPair } from "./bodyTemplates";
import { countPair, LINK_RULE, proveLinks, type PairCounts, type ProofLag, type ProofPair } from "./linkProof";

// Look up a tracker title against the curated library and return its
// shortLabel (RU + EN forms) if the matched template has metadata.
// Used by the Correlation Insights UI to render natural-language
// headlines like "Алкоголь и головная боль: возможная связь" instead
// of the safe but stiff fallback "При «X»: «Y»...". Top-15 templates
// are annotated by hand (see lifeStreams.ts shortLabel field).
export interface TrackerInsightLabel {
  /** Lowercase noun phrase, EN. e.g. "alcohol", "headaches". */
  en: string;
  /** Lowercase noun phrase, RU. e.g. "алкоголь", "головная боль". */
  ru: string;
}
export const lookupShortLabel = (
  trackerTitle: string,
): TrackerInsightLabel | null => {
  const id = matchTemplateIdByTitle(trackerTitle);
  if (!id) return null;
  for (const stream of LIFE_STREAMS) {
    for (const tpl of stream.templates) {
      if (tpl.id === id) {
        if (tpl.shortLabel && tpl.shortLabelRu) {
          return { en: tpl.shortLabel, ru: tpl.shortLabelRu };
        }
        return null;
      }
    }
  }
  return null;
};

// Whether either tracker in a pair is a sensitive template (intimacy,
// libido, ex). Used to hide correlations involving sensitive
// templates unless the user has opted in via Settings → "Show
// sensitive topics" (writes localStorage memap_show_sensitive=true).
export const isSensitiveTrackerTitle = (trackerTitle: string): boolean => {
  const id = matchTemplateIdByTitle(trackerTitle);
  if (!id) return false;
  for (const stream of LIFE_STREAMS) {
    for (const tpl of stream.templates) {
      if (tpl.id === id) return tpl.sensitive === true;
    }
  }
  return false;
};

const userOptedIntoSensitive = (): boolean => {
  try {
    return localStorage.getItem("memap_show_sensitive") === "true";
  } catch {
    return false;
  }
};

// ─── Polarity-aware framing helpers ─────────────────────────────────
//
// Each tracker has a semantic polarity — what does "Yes" actually
// mean for the user's wellbeing?
//   "good"    — Yes is the desired state (slept enough, exercised,
//               felt happy). problemWhen === "no" because it's a
//               PROBLEM when the user answered No.
//   "bad"     — Yes is the unwanted event (headache, argued, drank
//               alcohol). problemWhen === "yes".
//   "neutral" — Yes is just a thought or aspiration, neither good
//               nor bad: "wanted a child", "thought about emigrating",
//               "missed an ex". These have problemWhen === "yes" too
//               (the THRESHOLD signal is "this thought repeats often")
//               but they're not negative events. Listed by template id
//               below so the framing engine doesn't accidentally write
//               "Wanted a child × Joy: bad-bad pattern" — that would
//               be tone-deaf.
//
// Polarity drives WHICH headline template to pick (e.g. "they go
// together" vs "X may reduce Y" vs "unexpected pattern"). When
// polarity can't be confidently assigned we fall back to the safe
// generic "Possible connection" headline.
const NEUTRAL_TEMPLATE_IDS = new Set<string>([
  // markers from the research (Nov 7 2026): a period day, travel, heat, a weather change…
  ...MARKER_TEMPLATE_IDS,
  // "let something pass to avoid an argument": never judged, no hint that keeping quiet is wrong (Nov 12 2026)
  "let-it-pass",
  "wanted-child",
  "thought-about-emigrating",
  "wanted-leave-job",
  "thought-divorce",
  "wanted-life-change",
  "wanted-pet",
  "wanted-learn-new",
  "thought-career-change",
  "thought-about-someone-else",
  "missed-ex",
  "thought-about-going-back",
  "thought-third-country",
  // a bank, a doctor or an office is an errand, not a hard day (content review, Nov 9 2026)
  "local-institution-contact",
]);

export type TrackerPolarity = "good" | "bad" | "neutral";

export const trackerPolarity = (tracker: Tracker): TrackerPolarity => {
  const id = matchTemplateIdByTitle(tracker.title);
  if (id && NEUTRAL_TEMPLATE_IDS.has(id)) return "neutral";
  // problemWhen is the structural truth: a problem is signalled when
  // the user answered Yes (-> "bad") or No (-> "good").
  return tracker.problemWhen === "yes" ? "bad" : "good";
};

// Frame type derived from (polarity A, polarity B, phi sign). Drives
// which headline copy the UI uses. Five buckets total — kept tight so
// a single string per language stays readable for each.
//   "co-presence"  — same polarity + positive phi: both move together
//                     (sleep & joy go together; alcohol & headache
//                     show up on the same days).
//   "opposite"     — different polarity (one good, one bad) + negative
//                     phi: protective / disruptor pattern (exercise
//                     on days with less anxiety; arguments on days
//                     without joy).
//   "unexpected"   — anything else where both polarities are non-
//                     neutral but the phi direction goes against
//                     intuition. Framed with curiosity, not certainty.
//   "fallback"     — at least one tracker is neutral, or no metadata,
//                     so we don't claim a semantic interpretation.
export type CorrelationFrame =
  | "co-presence"
  | "opposite"
  | "unexpected"
  | "fallback";

export const correlationFrame = (
  polA: TrackerPolarity,
  polB: TrackerPolarity,
  phi: number,
): CorrelationFrame => {
  if (polA === "neutral" || polB === "neutral") return "fallback";
  const samePolarity = polA === polB;
  if (phi > 0 && samePolarity) return "co-presence";
  if (phi < 0 && !samePolarity) return "opposite";
  return "unexpected";
};

export type Lag = ProofLag;

export interface CorrelationResult {
  trackerA: Tracker;
  trackerB: Tracker;
  /** Lag: 0 = same day, +1 = A predicts B's value the next day,
   *  -1 = B's value yesterday correlates with A today. */
  lag: Lag;
  /** Phi coefficient, signed. Positive = A and B move together; negative = inverse. */
  phi: number;
  /** Chi-square statistic with Yates' continuity correction. */
  chiSquare: number;
  /** Number of (lag-aligned) day pairs where both were answered. */
  sharedDays: number;
  /** Risk ratio: P(B=yes | A=yes) / P(B=yes | A=no). >1 means B is more
   *  likely when A is yes. Used for the "X times more likely" UI text. */
  riskRatio: number;
  /** Semantic verdict on the pair:
   *  - "expected"   — pair is in our curated RELATED_QUESTIONS graph,
   *                   correlation is the kind we'd actually predict.
   *  - "unexpected" — both trackers are recognised templates but the
   *                   pair is NOT in the graph — likely coincidence.
   *  - "unknown"    — at least one tracker is genuinely custom and
   *                   we can't make a judgment. UI hides the badge. */
  semanticVerdict: "expected" | "unexpected" | "unknown";
  /** Raw 2x2 counts for the UI to display "9/12 days had X" framing. */
  counts: {
    bothYes: number; // A=yes, B=yes
    aYesBNo: number; // A=yes, B=no
    aNoBYes: number; // A=no,  B=yes
    bothNo: number;  // A=no,  B=no
  };
  /** Every link here is proved (linkProof.ts). "emerging": on fewer than 15 shared days, so the numbers may still move
   *  a lot ("still early" beside it); "stable": 15 or more. */
  stage: "emerging" | "stable";
}

// Chi-square for 1 degree of freedom at p = 0.01, for isHighlySignificant below.
const CHI2_P01 = 6.635;

/** Pearson's chi-square statistic with Yates' continuity correction
 *  for a 2×2 contingency table. */
const yatesChiSquare = (
  n11: number,
  n10: number,
  n01: number,
  n00: number,
): number => {
  const n = n11 + n10 + n01 + n00;
  if (n === 0) return 0;
  const rowA = n11 + n10;
  const rowB = n01 + n00;
  const colA = n11 + n01;
  const colB = n10 + n00;
  if (rowA === 0 || rowB === 0 || colA === 0 || colB === 0) return 0;
  const numerator = Math.pow(Math.abs(n11 * n00 - n10 * n01) - n / 2, 2) * n;
  const denom = rowA * rowB * colA * colB;
  return numerator / denom;
};

/** Risk ratio: P(B=yes | A=yes) / P(B=yes | A=no).
 *  >1 → B is more likely with A; <1 → less likely. */
const riskRatio = (n11: number, n10: number, n01: number, n00: number): number => {
  const probBGivenA = n11 + n10 > 0 ? n11 / (n11 + n10) : 0;
  const probBGivenNotA = n01 + n00 > 0 ? n01 / (n01 + n00) : 0;
  if (probBGivenNotA === 0) {
    // Avoid divide-by-zero. Conventionally use a small floor or report
    // Infinity; we'll report a large but finite ratio so the UI doesn't
    // break, plus a flag could be added later.
    return probBGivenA > 0 ? 99 : 1;
  }
  return probBGivenA / probBGivenNotA;
};

// Cluster id for a given template id — walks LIFE_STREAMS once.
// Used by the semantic verdict to upgrade "unknown" to "expected"
// when a custom tracker's saved cluster matches the library
// template's cluster.
const clusterIdForTemplateId = (tplId: string): string | null => {
  for (const stream of LIFE_STREAMS) {
    if (stream.templates.some((t) => t.id === tplId)) return stream.id;
  }
  return null;
};

/** Three-way verdict on the (a, b) pair semantics:
 *  - "expected"   in two cases:
 *      (a) both trackers map to template ids AND the pair (either
 *          direction) is in RELATED_QUESTIONS;
 *      (b) one is library-matched and the other is custom but
 *          carries a `cluster` field equal to the library tracker's
 *          cluster — softer signal but useful (1.7+).
 *  - "unexpected" if both trackers map to template ids BUT the pair
 *                 is not in the graph — likely coincidence.
 *  - "unknown"    fallback when we can't determine semantically. */
const pairSemanticVerdict = (
  a: Tracker,
  b: Tracker,
  phi: number,
): "expected" | "unexpected" | "unknown" => {
  // POLARITY CHECK FIRST (1.7.3+).
  //
  // Earlier version only checked the curated RELATED_QUESTIONS graph,
  // which flagged "good thing × bad thing inverse correlation" as
  // "unexpected" if the specific pair wasn't in the graph. But that's
  // the most expected relationship in the world: a good event and a
  // bad event SHOULD inversely correlate.
  //
  // New rule: if both trackers have non-neutral polarity, check
  // whether the observed phi sign matches what polarity logic
  // predicts:
  //   same polarity (pos×pos OR neg×neg) → positive phi expected
  //   opposite polarity (pos×neg)        → negative phi expected
  // Sign-match → "expected" regardless of graph membership.
  // Sign-mismatch → flow through to the graph for a second opinion.
  const polA = trackerPolarity(a);
  const polB = trackerPolarity(b);
  if (polA !== "neutral" && polB !== "neutral") {
    const samePolarity = polA === polB;
    const expectedPhiPositive = samePolarity;
    const observedPhiPositive = phi > 0;
    if (expectedPhiPositive === observedPhiPositive) {
      return "expected";
    }
    // Sign mismatch — could still be a real curated unexpected pair,
    // fall through to graph check.
  }

  const idA = matchTemplateIdByTitle(a.title);
  const idB = matchTemplateIdByTitle(b.title);

  // Both library-matched — use the curated graph as authoritative.
  if (idA && idB) {
    const aRelated = RELATED_QUESTIONS[idA] ?? [];
    if (aRelated.includes(idB)) return "expected";
    const bRelated = RELATED_QUESTIONS[idB] ?? [];
    if (bRelated.includes(idA)) return "expected";
    return "unexpected";
  }

  // Mixed pair: one library-matched, one custom-with-cluster. If
  // the custom tracker's cluster matches the library template's
  // cluster, that's an "expected" pair semantically — they belong
  // to the same theme. Custom user typed e.g. "Шумит сосед сверху"
  // and tagged the Theme as "Внешние события" → noisy-neighbors
  // template lives in the same cluster → expected pair.
  const libId = idA ?? idB;
  const customTracker = idA ? b : a;
  if (libId && customTracker.cluster) {
    const libCluster = clusterIdForTemplateId(libId);
    if (libCluster && libCluster === customTracker.cluster) {
      return "expected";
    }
  }

  return "unknown";
};

/** On the app's list of what goes together, this way round (lag 0: either way), and in the direction the two answers
 *  should go: both hard or both good together, a hard one without a good one. */
const knownPair = (a: Tracker, b: Tracker): ProofPair["known"] => {
  const ta = matchTemplateIdByTitle(a.title), tb = matchTemplateIdByTitle(b.title);
  const aToB = !!ta && !!tb && (RELATED_QUESTIONS[tb] ?? []).includes(ta), bToA = !!ta && !!tb && (RELATED_QUESTIONS[ta] ?? []).includes(tb);
  const pa = trackerPolarity(a), pb = trackerPolarity(b), either = pa === "neutral" || pb === "neutral";
  return (lag, together) => (lag === 0 ? aToB || bToA : lag === 1 ? aToB : bToA) && (either || together === (pa === pb));
};

/** The proved links between the active questions, at most `topN`: the well-counted ones first, then by strength. */
export const computeCorrelations = (
  trackers: Tracker[],
  entries: TrackerEntry[],
  topN: number = 5,
): CorrelationResult[] => {
  // a 2-week try has its own result screen: never compared, so it doesn't make the rest harder to prove
  const active = trackers.filter((t) => !t.archived && !t.id.endsWith("-test"));
  if (active.length < 2) return [];

  // Sensitive opt-in flag — read once per call. When false (default), pairs that include a sensitive template
  // (intimacy/libido/ex) are not compared. User can opt in via Settings.
  const includeSensitive = userOptedIntoSensitive();
  const pairs: ProofPair[] = [];
  for (let i = 0; i < active.length; i++) {
    for (let j = i + 1; j < active.length; j++) {
      const a = active[i];
      const b = active[j];
      if (!includeSensitive && (isSensitiveTrackerTitle(a.title) || isSensitiveTrackerTitle(b.title))) continue;
      // True by nature (a follow-up and its question, two sides of one thing): not a link.
      if (isNaturalPair(matchTemplateIdByTitle(a.title), matchTemplateIdByTitle(b.title))) continue;
      pairs.push({ a, b, known: knownPair(a, b) });
    }
  }

  const out: CorrelationResult[] = [];
  proveLinks(pairs, entries).forEach((p, i) => {
    if (p) out.push(resultOf(pairs[i].a, pairs[i].b, p.lag, p.counts, p.phi));
  });
  // Stable first, then by strength, what is known to go together a little ahead.
  const bump = (x: CorrelationResult) => (x.semanticVerdict === "expected" ? 0.02 : x.semanticVerdict === "unexpected" ? -0.02 : 0);
  out.sort((x, y) => Number(y.stage === "stable") - Number(x.stage === "stable") || Math.abs(y.phi) + bump(y) - (Math.abs(x.phi) + bump(x)));
  return out.slice(0, topN);
};
const resultOf = (a: Tracker, b: Tracker, lag: ProofLag, counts: PairCounts, phi: number): CorrelationResult => {
  const { bothYes, aYesBNo, aNoBYes, bothNo } = counts, sharedDays = bothYes + aYesBNo + aNoBYes + bothNo;
  return {
    trackerA: a, trackerB: b, lag, phi, counts, sharedDays,
    chiSquare: yatesChiSquare(bothYes, aYesBNo, aNoBYes, bothNo),
    riskRatio: riskRatio(bothYes, aYesBNo, aNoBYes, bothNo),
    semanticVerdict: pairSemanticVerdict(a, b, phi),
    stage: sharedDays >= 15 ? "stable" : "emerging",
  };
};

/** Links already proved, told in the numbers of a shorter period (a report's own days): only those that hold there too. */
export const linksWithin = (links: CorrelationResult[], entries: TrackerEntry[]): CorrelationResult[] =>
  links.flatMap((c) => {
    const p = countPair(c.trackerA.id, c.trackerB.id, c.lag, entries);
    return Math.sign(p.phi) === Math.sign(c.phi) && Math.abs(p.phi) >= LINK_RULE.minPhi ? [resultOf(c.trackerA, c.trackerB, c.lag, p.counts, p.phi)] : [];
  });

/** Strength label for the UI: weak / moderate / strong. */
export const phiStrengthLabel = (phi: number): "mild" | "moderate" | "strong" => {
  const a = Math.abs(phi);
  if (a >= 0.5) return "strong";
  if (a >= 0.35) return "moderate";
  return "mild";
};

/** Highly-significant flag: chi² ≥ 6.64 → p < 0.01 → robust. */
export const isHighlySignificant = (chiSquare: number): boolean => chiSquare >= CHI2_P01;
