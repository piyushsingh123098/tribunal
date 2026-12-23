import type { DataPack } from "@/lib/data/pack";
import type { Opening, Stance, Verdict } from "./schemas";
import { extractNumbers } from "./verify";

/**
 * Phase 2.2 reasoning rules that code can check: momentum isn't a business
 * argument, valuation must be argued, evaluative words need a comparison,
 * conditions run both ways, and the stance comes from the factor weights.
 */

/** Price level, returns, moving averages, volatility, drawdown, 52-week range. */
export const MOMENTUM_FACTS = new Set([
  "F1",
  "F2",
  "F3",
  "F4",
  "F5",
  "F19",
  "F20",
  "F21",
  "F22",
  "F23",
  "F24",
  "F25",
  "F26",
]);

/** A factor that cites only how the share traded. */
export const isMomentumOnly = (evidence: string[]) =>
  evidence.length > 0 && evidence.every((id) => MOMENTUM_FACTS.has(id));

const MULTIPLES = ["F7", "F8"]; // P/E, P/B
const RETURNS_AND_GROWTH = ["F11", "F12", "F17", "F18", "F34", "F35"];
const BANK_FACTS = ["F27", "F28", "F29", "F30", "F31", "F32", "F33"];

/** The pairs a valuation argument may compare in this pack, or null if it can't make one. */
function valuationPairs(pack: DataPack): [string[], string[]] | null {
  const has = (id: string) => pack.facts.some((f) => f.id === id);
  const bank = BANK_FACTS.some(has);
  const multiples = (bank ? ["F8"] : MULTIPLES).filter(has);
  const bases = (bank ? ["F11"] : RETURNS_AND_GROWTH).filter(has);
  return multiples.length && bases.length ? [multiples, bases] : null;
}

/** True when no argument compares a multiple with returns or growth. */
export function lacksValuationArgument(pack: DataPack, o: Opening): boolean {
  const pairs = valuationPairs(pack);
  if (!pairs) return false;
  const [multiples, bases] = pairs;
  return !o.arguments.some(
    (a) =>
      a.evidence.some((id) => multiples.includes(id)) &&
      a.evidence.some((id) => bases.includes(id)),
  );
}

const VALUATION_WORDS =
  /\b(?:valuation|valued|P\/E|P\/B|price[- ]to[- ](?:earnings|book)|multiples?)\b/i;
export const summaryLacksValuation = (summary: string) =>
  !VALUATION_WORDS.test(summary);

const EVALUATIVE =
  /\b(?:thin|premium|cheap(?:er|est)?|expensive|world[- ]class|elite|historically|peer[- ]leading)\b/gi;
const DISCLAIMER = /no peer or history data/i;
const ids = (text: string) => new Set(text.match(/\bF\d+\b/g) ?? []);

/**
 * Evaluative words used without a comparison between two pack facts. An item
 * compares when it cites two facts; prose (thesis, summary) when the sentence
 * itself gives two figures or two fact IDs.
 */
export function uncomparedWords(text: string, evidence?: string[]): string[] {
  if (DISCLAIMER.test(text)) return [];
  if (evidence) {
    const facts = new Set([
      ...evidence.filter((id) => /^F/.test(id)),
      ...ids(text),
    ]);
    return facts.size >= 2
      ? []
      : [...text.matchAll(EVALUATIVE)].map((m) => m[0]);
  }
  return text.split(/(?<=[.!?])\s+/).flatMap((sentence) => {
    const words = [...sentence.matchAll(EVALUATIVE)].map((m) => m[0]);
    if (!words.length) return [];
    const compared =
      ids(sentence).size >= 2 || extractNumbers(sentence).length >= 2;
    return compared ? [] : words;
  });
}

const TREND =
  /\b(?:for (?:two|three|four|\d+) (?:more |consecutive )?(?:quarters|years)|consecutive|again|keeps?|continues? to|another (?:quarter|year)|over (?:the next|time)|turns? (?:negative|positive))\b/i;

/** A condition must compare two pack values, or give one with a direction over time. */
export function isWeakCondition(condition: string): boolean {
  const cited = new Set(condition.match(/\b[FN]\d+\b/g) ?? []);
  if (cited.size >= 2) return false;
  return (
    cited.size === 0 ||
    !TREND.test(condition) ||
    /\bcurrent(?:ly)?\b/i.test(condition)
  );
}

const ABOVE =
  /\b(?:above|exceeds?|surpass(?:es)?|overtakes?|outpaces?|(?:higher|greater|faster) than)\b/i;
const BELOW = /\b(?:below|under|lags?|trails?|(?:lower|less|slower) than)\b/i;
/** Wording that makes a comparison more than "A is above B": left alone. */
const NOT_PLAIN = /\b(?:and|or|while|further|not|no longer|never)\b/i;

/**
 * The pack's figures if a condition is already met today, so it can't change
 * the view: "ROCE [F12] stays above ROE [F11]" at 45.7% against 38.6%. Reads
 * only plain comparisons of two facts in the same unit, and "turns negative".
 */
export function alreadyHolds(pack: DataPack, condition: string): string | null {
  if (NOT_PLAIN.test(condition)) return null;
  const cited = [...condition.matchAll(/\bF\d+\b/g)];
  const [a, b] = cited.map((m) => pack.facts.find((f) => f.id === m[0]));
  if (!a) return null;
  if (cited.length === 1) {
    const holds =
      (/\bturns? negative\b/i.test(condition) && a.value < 0) ||
      (/\bturns? positive\b/i.test(condition) && a.value > 0);
    return holds ? a.display : null;
  }
  if (cited.length !== 2 || !b || a.unit !== b.unit) return null;
  const between = condition.slice(cited[0]!.index, cited[1]!.index);
  const above = ABOVE.test(between);
  if (above === BELOW.test(between)) return null; // neither, or both
  const holds = above ? a.value > b.value : a.value < b.value;
  return holds ? `${a.display} against ${b.display}` : null;
}

export const isOneSided = (v: Pick<Verdict, "what_would_change_view">) =>
  !(["Favourable", "Cautious"] as const).every((t) =>
    v.what_would_change_view.some((c) => c.towards === t),
  );

/** A lead this large in summed weights decides the stance. */
export const STANCE_LEAD = 3;
export const HIGH_CONFIDENCE_LEAD = 3;

/** Opening arguments may be market context; decisive factors need one per side. */
export const isUnbalanced = (v: Pick<Verdict, "decisive_factors">) =>
  !(["bull", "bear"] as const).every((side) =>
    v.decisive_factors.some((f) => f.favours === side),
  );

/** Strength an argument citing only price facts may have. */
export const MARKET_CONTEXT_STRENGTH = 2;

/** Facts whose absence makes any verdict shaky. */
const KEY_FACTS =
  /^(?:P\/E|P\/B|Return on equity|ROCE|Return on capital|Operating margin|Net profit margin|Debt to equity|Revenue growth|Earnings growth|Gross NPA|Net NPA|Capital adequacy)/;

/** The official stance, confidence and totals, from the factor weights and the pack. */
export function decideVerdict(pack: DataPack, v: Verdict): Verdict {
  const total = (side: "bull" | "bear") =>
    v.decisive_factors
      .filter((f) => f.favours === side && !isMomentumOnly(f.evidence))
      .reduce((sum, f) => sum + f.weight, 0);
  const scores = { bull: total("bull"), bear: total("bear") };
  const lead = scores.bull - scores.bear;
  const weight_stance: Stance =
    lead >= STANCE_LEAD
      ? "Favourable"
      : lead <= -STANCE_LEAD
        ? "Cautious"
        : "Neutral";
  // Publish only what the weights and the Judge agree on.
  const agree = weight_stance === v.judge_stance;
  const stance: Stance = agree ? weight_stance : "Neutral";
  const keyMissing = pack.missing.some((m) => KEY_FACTS.test(m));
  const confidence =
    keyMissing || Math.abs(lead) <= 1
      ? "low"
      : agree &&
          Math.abs(lead) >= HIGH_CONFIDENCE_LEAD &&
          pack.notes.length === 0 &&
          pack.missing.length === 0
        ? "high"
        : "medium";
  return { ...v, scores, stance, weight_stance, confidence };
}
