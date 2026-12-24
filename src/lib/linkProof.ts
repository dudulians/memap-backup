// When two answers may be called a link (Dec 24 2026, the user: «сразу сделать так, чтобы не было случайных связей»).
//
// What was wrong: every pair of questions is compared three ways (the same day, the next, the day before). With eight
// questions that is 84 comparisons, looked at again every evening, and each had only to beat "1 in 20 by chance". So
// people whose answers had nothing to do with each other still got links: nearly all of them within four weeks
// (simulated evening by evening on this code: 89 of 100 with four questions, 100 of 100 with eight).
//
// The rule now:
// 1. The chance a link must beat is shared between all the comparisons that can be made that evening, so more questions
//    don't bring more coincidences. Nine tenths of it go to what is known to go together (relatedQuestions.ts) in the
//    direction it should go, so a likely link is not held back by dozens of unlikely ones.
// 2. The exact count (Fisher), not an estimate: with two or three weeks of answers the estimate is too generous.
// 3. Streaks count for less: ten hard days in a row are not ten separate proofs (Bartlett's correction).
// 4. Days are walked in order, as they were lived. A link found on some evening stays while the answers still agree with
//    it; one more answer or one more question doesn't take it away. It goes when it stops holding.
//
// What it gives (same simulation): with answers that have nothing to do with each other, about 3 people of 100 see any
// link within four weeks. A strong real one (8 of 10 days with it, 2 of 10 without) shows by day 25 for half the people,
// a very strong one (9 and 1 of 10) by day 17. The numbers below were picked for that; a looser rule is faster by a few
// days and lets in two or three times more chance. Until then the "guess to check" (earlyFinding.ts) says it may be chance.
import type { Tracker, TrackerEntry } from "@/types/tracker";

export type ProofLag = -1 | 0 | 1;
/** A pair to compare; `known`: this way round and in this direction it is on the app's list of what goes together. */
export interface ProofPair { a: Tracker; b: Tracker; known: (lag: ProofLag, together: boolean) => boolean }
export interface PairCounts { bothYes: number; aYesBNo: number; aNoBYes: number; bothNo: number }
export interface Proof { lag: ProofLag; counts: PairCounts; phi: number }

/** `chance`: the most that chance alone may have on one evening, all comparisons together; after `calmAfter` answered days
 *  it shrinks, so a year of looking every evening doesn't add up. `knownShare`: the part of it for what is known to go
 *  together. `side`: days needed with each answer. `holds`: a found link stays while it alone still beats this.
 *  `minPhi`: too weak to be of use, however many days prove it. */
export const LINK_RULE = { chance: 0.015, calmAfter: 28, knownShare: 0.9, side: 5, holds: 0.05, minPhi: 0.25 };

/** The chance of a result this far from "nothing to do with each other" (chi-square, one degree of freedom). */
const chiP = (x: number): number => {
  const z = Math.sqrt(x / 2), t = 1 / (1 + 0.5 * z);
  return t * Math.exp(-z * z - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807
    + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))));
};
/** The chi-square that chance reaches with probability p. */
const chiOf = (p: number): number => {
  let lo = 0, hi = 200;
  for (let i = 0; i < 50; i++) { const mid = (lo + hi) / 2; if (chiP(mid) > p) lo = mid; else hi = mid; }
  return hi;
};
const LOG_FACT = [0];
const logFact = (n: number): number => { for (let i = LOG_FACT.length; i <= n; i++) LOG_FACT.push(LOG_FACT[i - 1] + Math.log(i)); return LOG_FACT[n]; };
/** Fisher's exact test: how often the same numbers of days fall this far apart by chance alone (this very split counted
 *  by half, "mid-p"). `oneWay`: only in the direction it went, for what was expected to go that way beforehand. */
export const fisher = ({ bothYes: a, aYesBNo: b, aNoBYes: c, bothNo: d }: PairCounts, oneWay = false): number => {
  const r1 = a + b, r2 = c + d, c1 = a + c, n = r1 + r2;
  const base = logFact(r1) + logFact(r2) + logFact(c1) + logFact(n - c1) - logFact(n);
  const p = (x: number) => Math.exp(base - logFact(x) - logFact(r1 - x) - logFact(c1 - x) - logFact(r2 - c1 + x));
  const here = p(a), at = here * (1 + 1e-7), up = a * n >= r1 * c1;
  let sum = -here / 2;
  for (let x = Math.max(0, c1 - r2); x <= Math.min(r1, c1); x++) { const q = p(x); if (q <= at && (!oneWay || (up ? x >= a : x <= a))) sum += q; }
  return Math.min(1, sum);
};
const phiOf = (a: number, b: number, c: number, d: number): number => {
  const den = Math.sqrt((a + b) * (c + d) * (a + c) * (b + d));
  return den === 0 ? 0 : (a * d - b * c) / den;
};

/** The same pair counted in other days (a report's own period). */
export const countPair = (a: string, b: string, lag: ProofLag, entries: TrackerEntry[]): Proof => {
  const of = (id: string) => new Map(entries.filter((e) => e.trackerId === id && typeof e.value === "boolean").map((e) => [dayNumber(e.date), e.value as boolean]));
  const A = of(a), B = of(b), c: PairCounts = { bothYes: 0, aYesBNo: 0, aNoBYes: 0, bothNo: 0 };
  for (const [day, x] of A) {
    const y = B.get(day + lag);
    if (y !== undefined) c[x ? (y ? "bothYes" : "aYesBNo") : y ? "aNoBYes" : "bothNo"]++;
  }
  return { lag, counts: c, phi: phiOf(c.bothYes, c.aYesBNo, c.aNoBYes, c.bothNo) };
};

const dayNumber = (iso: string) => { const [y, m, d] = iso.split("-").map(Number); return Math.round(Date.UTC(y, m - 1, d) / 86_400_000); };
const LAGS: ProofLag[] = [0, 1, -1];

/** For each pair: the way round it is proved in (the strongest one), or null. */
export const proveLinks = (pairs: ProofPair[], entries: TrackerEntry[]): (Proof | null)[] => {
  const slot = new Map<string, number>();
  for (const { a, b } of pairs) for (const x of [a, b]) if (!slot.has(x.id)) slot.set(x.id, slot.size);
  const q = slot.size, byDay = new Map<number, Int8Array>();
  for (const e of entries) {
    const i = slot.get(e.trackerId);
    if (i === undefined || typeof e.value !== "boolean") continue;
    const day = dayNumber(e.date);
    let row = byDay.get(day);
    if (!row) byDay.set(day, (row = new Int8Array(q).fill(-1)));
    row[i] = e.value ? 1 : 0;
  }
  const at = pairs.map(({ a, b }) => [slot.get(a.id)!, slot.get(b.id)!]);
  const size = pairs.length * 3;
  // four counts for each pair and way round: 2 × A + B
  const n = new Int32Array(size * 4), known = new Uint8Array(size * 2), found = new Int8Array(size);
  pairs.forEach((p, i) => LAGS.forEach((lag, l) => { known[(i * 3 + l) * 2] = p.known(lag, false) ? 1 : 0; known[(i * 3 + l) * 2 + 1] = p.known(lag, true) ? 1 : 0; }));
  // how much each question repeats itself from day to day (four counts: yesterday × today)
  const runs = new Int32Array(q * 4), stick = new Float64Array(q);
  const counts = (s: number): PairCounts => ({ bothYes: n[s * 4 + 3], aYesBNo: n[s * 4 + 2], aNoBYes: n[s * 4 + 1], bothNo: n[s * 4] });
  const crit = new Map<number, number>();
  const critOf = (p: number) => { let x = crit.get(p); if (x === undefined) crit.set(p, (x = chiOf(p))); return x; };
  /** the streaks taken out: what this many days are worth, times phi squared */
  const worth = (s: number, phi: number) => {
    const [a, b] = at[(s / 3) | 0], total = n[s * 4] + n[s * 4 + 1] + n[s * 4 + 2] + n[s * 4 + 3], r = Math.max(0, stick[a] * stick[b]);
    return total * ((1 - r) / (1 + r)) * phi * phi;
  };
  const phiAt = (s: number) => phiOf(n[s * 4 + 3], n[s * 4 + 2], n[s * 4 + 1], n[s * 4]);

  const { chance, calmAfter, knownShare, side, holds, minPhi } = LINK_RULE;
  let lived = 0;
  for (const day of [...byDay.keys()].sort((x, y) => x - y)) {
    const row = byDay.get(day)!, before = byDay.get(day - 1);
    if (before) for (let i = 0; i < q; i++) if (row[i] >= 0 && before[i] >= 0) runs[i * 4 + before[i] * 2 + row[i]]++;
    for (let i = 0; i < q; i++) stick[i] = phiOf(runs[i * 4 + 3], runs[i * 4 + 2], runs[i * 4 + 1], runs[i * 4]);
    let likely = 0, other = 0;
    for (let i = 0; i < pairs.length; i++) {
      const [a, b] = at[i];
      if (row[a] >= 0 && row[b] >= 0) n[i * 12 + row[a] * 2 + row[b]]++;
      if (before) {
        // A the day before, B today; then B the day before, A today
        if (before[a] >= 0 && row[b] >= 0) n[i * 12 + 4 + before[a] * 2 + row[b]]++;
        if (before[b] >= 0 && row[a] >= 0) n[i * 12 + 8 + row[a] * 2 + before[b]]++;
      }
      for (let l = 0; l < 3; l++) {
        const s = i * 3 + l;
        if (!enough(n, s, side)) continue;
        if (known[s * 2] || known[s * 2 + 1]) likely++; else other++;
      }
    }
    const now = chance / Math.max(1, ++lived / calmAfter);
    const pKnown = (now * knownShare) / Math.max(1, likely), pOther = (now * (1 - knownShare)) / Math.max(1, other);
    for (let s = 0; s < size; s++) {
      if (!enough(n, s, side)) continue;
      const phi = phiAt(s), sign = phi > 0 ? 1 : -1, w = worth(s, phi);
      if (found[s] !== 0 && (found[s] !== sign || w < critOf(holds))) found[s] = 0;
      if (found[s] !== 0 || Math.abs(phi) < minPhi) continue;
      const expected = known[s * 2 + (sign > 0 ? 1 : 0)] === 1, p = expected ? pKnown : pOther;
      if (w >= critOf(expected ? p * 2 : p) && fisher(counts(s), expected) <= p) found[s] = sign;
    }
  }
  return pairs.map((_, i) => {
    let best: Proof | null = null;
    LAGS.forEach((lag, l) => {
      const s = i * 3 + l;
      if (found[s] === 0) return;
      const phi = phiAt(s);
      // the same day first when they are as strong
      if (!best || Math.abs(phi) > Math.abs(best.phi) + (best.lag === 0 ? 0.01 : 0)) best = { lag, counts: counts(s), phi };
    });
    return best;
  });
};
/** Enough days with each answer of both questions to compare at all. */
const enough = (n: Int32Array, s: number, side: number) => {
  const no = n[s * 4], bYes = n[s * 4 + 1], aYes = n[s * 4 + 2], both = n[s * 4 + 3];
  return aYes + both >= side && no + bYes >= side && bYes + both >= 3 && no + aYes >= 3;
};
