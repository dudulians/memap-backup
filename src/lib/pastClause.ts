// The answer clauses in the past, English only (early finding, Dec 24 2026). A link tells what usually happens, so its
// clauses are in the present ("On days you sleep under 7 hours, you usually feel drained"). An early finding tells what
// happened on two or three days: "You felt drained after work on 2 of 3 days", never "you feel drained" (that would
// claim a habit three days can't show). Russian stays in the present there: its past tense carries a gender.
// Checked against every clause of answerSentences.ts by scripts/check-past-clauses.mjs.
const IRREGULAR: Record<string, string> = {
  are: "were", is: "was", am: "was", have: "had", has: "had", do: "did", does: "did", get: "got", go: "went", feel: "felt", say: "said",
  see: "saw", think: "thought", run: "ran", wake: "woke", sleep: "slept", eat: "ate", drink: "drank", spend: "spent", take: "took", keep: "kept",
  put: "put", make: "made", buy: "bought", leave: "left", send: "sent", wear: "wore", hit: "hit", let: "let", hear: "heard", come: "came",
  write: "wrote", read: "read", speak: "spoke", understand: "understood", fall: "fell", hurt: "hurt", lose: "lost", give: "gave", fit: "fit",
  stand: "stood", become: "became", mean: "meant", tell: "told", find: "found", bring: "brought", pay: "paid", hold: "held", deal: "dealt", goes: "went",
};
/** The present as written in the clauses ("hurts", "tries", "races") → its base form. */
const base = (v: string): string => {
  if (IRREGULAR[v]) return v;
  if (v.endsWith("ies")) return `${v.slice(0, -3)}y`;
  if (/(ss|sh|ch|x|z)es$/.test(v)) return v.slice(0, -2);
  if (v.endsWith("s") && !v.endsWith("ss")) return v.slice(0, -1);
  return v;
};
const DOUBLE = new Set(["skip", "stop", "nap", "snap", "shop", "drop", "slip", "sob", "pet", "screenshot"]);
const pastVerb = (v: string): string => {
  const b = base(v);
  if (IRREGULAR[b]) return IRREGULAR[b];
  if (b.endsWith("e")) return `${b}d`;
  if (/[^aeiou]y$/.test(b)) return `${b.slice(0, -1)}ied`;
  if (DOUBLE.has(b)) return `${b}${b[b.length - 1]}ed`;
  return `${b}ed`;
};
/** The second verb of a clause and the words the rule below can't know. */
const REST: [RegExp, string][] = [
  [/\bthan you want\b/, "than you wanted"], [/\bwhat you want\b/, "what you wanted"], [/\bwhat you write\b/, "what you wrote"], [/\bwhat you mean\b/, "what you meant"],
  [/\bthat isn't\b/, "that wasn't"], [/\bwhat isn't\b/, "what wasn't"], [/\byou don't really want\b/, "you didn't really want"], [/\byourself you like\b/, "yourself you liked"],
  [/\bor hurts\b/, "or hurt"], [/\bor falls\b/, "or fell"], [/\bor skips\b/, "or skipped"], [/\bor gasp\b/, "or gasped"], [/\bor write\b/, "or wrote"],
  [/\bor watch streams\b/, "or watched streams"], [/\byou fit in\b/, "you fit in"],
];
/** "you ~feel drained after work" → "you felt drained after work"; "there's ~no intimacy" → "there was no intimacy". */
export const pastClause = (clause: string): string => {
  const at = clause.indexOf("~");
  const before = at >= 0 ? clause.slice(0, at) : "", after = at >= 0 ? clause.slice(at + 1) : clause;
  const rest = (s: string) => REST.reduce((x, [re, to]) => x.replace(re, to), s);
  // the verb stands before the mark: "you are ~intimate", "there's ~no…", "you're ~on a screen"
  const be = /('s|'re|\bis|\bare) $/.exec(before);
  if (be) {
    const w = be[1] === "'s" ? " was" : be[1] === "'re" ? " were" : IRREGULAR[be[1]];
    return `${before.slice(0, be.index)}${w} ${rest(after)}`.replace(/\s+/g, " ").trim();
  }
  const NOT: Record<string, string> = { "don't": "didn't", "doesn't": "didn't", "isn't": "wasn't", "aren't": "weren't", "can't": "couldn't" };
  const [verb, ...others] = after.split(" ");
  const past = NOT[verb] ?? pastVerb(verb);
  return `${before}${past}${others.length ? ` ${rest(others.join(" "))}` : ""}`.replace(/\s+/g, " ").trim();
};
