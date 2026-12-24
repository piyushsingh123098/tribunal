import type { DataPack, Fact } from "@/lib/data/pack";

/**
 * Checks the direction of a comparison between two of the pack's metrics:
 * "earnings yield far exceeds return on capital" fails at 5.5% against 45.7%.
 * Reads only plain statements about today, in the same unit, and stays silent
 * on anything else: a missed error is better than a redo over a fair claim.
 */

/** Most specific first: "earnings yield" must not be read as earnings. */
const METRICS: [RegExp, string[]][] = [
  [/\b(?:earnings yield|E\/P)\b/gi, ["F36"]],
  [/\bdividend yield\b/gi, ["F10"]],
  [/\b(?:ROCE|return on capital(?: employed)?)\b/gi, ["F12"]],
  [/\b(?:ROE|return on equity)\b/gi, ["F11"]],
  [/\boperating (?:profit )?margins?\b/gi, ["F13"]],
  [/\bnet (?:profit )?margins?\b/gi, ["F14"]],
  [/\bdebt[- ]to[- ]equity\b/gi, ["F15"]],
  [/\bcurrent ratio\b/gi, ["F16"]],
  [/\bEV\/EBITDA\b/gi, ["F9"]],
  [/\b(?:P\/E|price[- ]to[- ]earnings)\b/gi, ["F7"]],
  [/\b(?:P\/B|price[- ]to[- ]book)\b/gi, ["F8"]],
  [/\bgross NPAs?\b/gi, ["F27"]],
  [/\bnet NPAs?\b/gi, ["F28"]],
  [/\b(?:advances|loan) growth\b/gi, ["F32"]],
  [/\bdeposits? growth\b/gi, ["F33"]],
  // Quarterly or full-year, unless the text says which.
  [/\bquarterly (?:revenue|sales) growth\b/gi, ["F17"]],
  [/\b(?:full[- ]year|annual) (?:revenue|sales) growth\b/gi, ["F34"]],
  [/\b(?:revenue|sales) growth\b/gi, ["F17", "F34"]],
  [/\bquarterly (?:earnings|profit) growth\b/gi, ["F18"]],
  [/\b(?:full[- ]year|annual) (?:earnings|profit) growth\b/gi, ["F35"]],
  [/\b(?:earnings|profit) growth\b/gi, ["F18", "F35"]],
  [/\b52-week high\b/gi, ["F4"]],
  [/\b52-week low\b/gi, ["F5"]],
  [/\b50[- ]?(?:day (?:moving )?average|DMA)\b/gi, ["F22"]],
  [/\b200[- ]?(?:day (?:moving )?average|DMA)\b/gi, ["F23"]],
  [/\b(?:share|stock) price\b/gi, ["F1"]],
];

const COMPARATOR =
  /\b(?:(exceed(?:s|ed|ing)?|above(?![- ]average)|(?:higher|greater|larger|more|faster) than|outpac(?:es?|ed|ing)|surpass(?:es|ed|ing)?)|(below(?![- ]average)|(?:lower|less|smaller|slower) than|lags?|lagging))\b/gi;

/** Not a statement about today: denied, conditional, a wish or a change. */
const NOT_PLAIN =
  /\b(?:not|no longer|never|nor|without|if|unless|until|should|would|could|may|might|must|will|were|rather|fell|fallen|falls?|dropp?(?:ed|s)?|declin\w+|rose|risen|rises?|grew|grown|improv\w+|widen\w+|narrow\w+)\b|n't\b/i;
/** The second metric is scaled, adjusted, averaged, dated or only part of the comparison. */
const NOT_THE_METRIC =
  /[;:]|[.,]\s|\b(?:and|or|but|while|whereas|half|double|twice|triple|thrice|third|times|average|typical|peers?|sector|industry|histor\w+|previous|prior|earlier|last|organic|adjusted|core|offsets?|compensat\w+|justif\w+|support\w*|covers?|enough|implied|suggested|expected)\b/i;
const NEW_CLAUSE = /;|[.!?]\s|\b(?:while|whereas|but|although|though)\b/i;
const HYPOTHETICAL_END =
  /^[^.;,]{0,30}\b(?:would|could|should|might|justif\w+|warrants?|suggests?|implies)\b/i;
/** How far from the comparison word a metric may stand, in characters. */
const LEFT_REACH = 90;
const RIGHT_REACH = 60;

/** Growth in the latest quarter; F34 and F35 are full-year. */
const QUARTERLY = ["F17", "F18"];

type Mention = { ids: string[]; start: number; end: number };

function mentions(text: string): Mention[] {
  const found: Mention[] = [];
  for (const [pattern, ids] of METRICS)
    for (const m of text.matchAll(pattern)) {
      const start = m.index;
      const end = start + m[0].length;
      if (!found.some((x) => start < x.end && end > x.start))
        found.push({ ids, start, end });
    }
  return found.sort((a, b) => a.start - b.start);
}

export type WrongComparison = {
  /** "earnings yield far exceeds return on capital" */
  text: string;
  /** Today's figures: "Earnings yield (1/P/E) 5.5%, ROCE (FY26) 45.7%" */
  now: string;
};

/** Comparisons whose direction the pack contradicts. */
export function wrongComparisons(
  pack: DataPack,
  text: string,
  evidence: string[] = [],
): WrongComparison[] {
  const all = mentions(text);
  const factsOf = ({ ids }: Mention): Fact[] => {
    const known = pack.facts.filter((f) => ids.includes(f.id));
    const cited = known.filter((f) => evidence.includes(f.id));
    return cited.length ? cited : known;
  };
  return [...text.matchAll(COMPARATOR)].flatMap((m) => {
    const start = m.index;
    const end = start + m[0].length;
    const left = all.findLast((x) => x.end <= start);
    const right = all.find((x) => x.start >= end);
    if (!left || !right) return [];
    if (start - left.end > LEFT_REACH || right.start - end > RIGHT_REACH)
      return [];
    const before = text.slice(left.end, start);
    if (NEW_CLAUSE.test(before) || NOT_PLAIN.test(before)) return [];
    // "If earnings yield exceeds ROE": the doubt comes before the metric.
    if (
      /\b(?:if|unless|until|not|whether)\s(?:\w+\s){0,2}$/i.test(
        text.slice(0, left.start),
      )
    )
      return [];
    if (NOT_THE_METRIC.test(text.slice(end, right.start))) return [];
    if (HYPOTHETICAL_END.test(text.slice(right.end))) return [];

    const [ofLeft, ofRight] = [factsOf(left), factsOf(right)];
    // "Revenue growth outpaces earnings growth": over the same period.
    const samePeriod = ofLeft.length > 1 && ofRight.length > 1;
    const pairs = ofLeft
      .flatMap((a) => ofRight.map((b) => [a, b] as const))
      .filter(
        ([a, b]) =>
          !samePeriod || QUARTERLY.includes(a.id) === QUARTERLY.includes(b.id),
      );
    const above = m[1] !== undefined;
    const contradicted = ([a, b]: readonly [Fact, Fact]) =>
      above ? a.value < b.value : a.value > b.value;
    if (
      !pairs.length ||
      pairs.some(([a, b]) => a.id === b.id || a.unit !== b.unit) ||
      !pairs.every(contradicted)
    )
      return [];
    const [a, b] = pairs[0]!;
    return [
      {
        text: text.slice(left.start, right.end),
        now: `${a.label} ${a.display}, ${b.label} ${b.display}`,
      },
    ];
  });
}
