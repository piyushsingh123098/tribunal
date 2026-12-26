import type { DataPack } from "@/lib/data/pack";
import {
  STANCES,
  type JudgeVote,
  type Opening,
  type Stance,
  type Verdict,
} from "./schemas";
import type { StepVerification } from "./tribunal";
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

/** An argument whose facts are all about price, whatever news it also cites: it gets no weight. */
export function decidesOnMomentum(evidence: string[]): boolean {
  const facts = evidence.filter((id) => /^F\d/.test(id));
  return facts.length > 0 && isMomentumOnly(facts);
}

const MULTIPLES = ["F7", "F8", "F36"]; // P/E, P/B, earnings yield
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

/** Gross and net versions of one figure: net can't pass gross in practice. */
const NEVER_CROSS = [
  ["F13", "F14"], // operating and net margin
  ["F27", "F28"], // gross and net NPA
];

/** A condition must compare two pack values, or give one with a direction over time. */
export function isWeakCondition(condition: string): boolean {
  const cited = new Set(condition.match(/\b[FN]\d+\b/g) ?? []);
  if (NEVER_CROSS.some((pair) => pair.every((id) => cited.has(id))))
    return true;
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

/** Pairs worth watching. The first rising above the second is good news. */
const WATCHED_PAIRS: [string, string, string, string][] = [
  ["F12", "ROCE", "F11", "ROE"],
  ["F35", "Earnings growth", "F34", "revenue growth"],
  ["F18", "Quarterly earnings growth", "F17", "quarterly revenue growth"],
  ["F17", "Quarterly revenue growth", "F34", "full-year revenue growth"],
  ["F18", "Quarterly earnings growth", "F35", "full-year earnings growth"],
];
const WATCHED_SIGNS: [string, string][] = [
  ["F34", "Revenue growth"],
  ["F35", "Earnings growth"],
];
/** One value over time, so that both directions always have an option. */
const WATCHED_TRENDS: [string, string, good: "rises" | "falls"][] = [
  ["F11", "ROE", "rises"],
  ["F13", "Operating margin", "rises"],
  ["F28", "Net NPA", "falls"],
];

/** Conditions that aren't true for this stock today, for the Judge to pick from. */
export function openConditions(
  pack: DataPack,
): Verdict["what_would_change_view"] {
  const value = (id: string) => pack.facts.find((f) => f.id === id)?.value;
  const all: Verdict["what_would_change_view"] = [];
  for (const [a, nameA, b, nameB] of WATCHED_PAIRS) {
    if (value(a) === undefined || value(b) === undefined) continue;
    const pair = (verb: string) => `${nameA} [${a}] ${verb} ${nameB} [${b}]`;
    all.push(
      { condition: pair("rises above"), towards: "Favourable" },
      { condition: pair("falls below"), towards: "Cautious" },
    );
  }
  for (const [id, name] of WATCHED_SIGNS)
    if (value(id) !== undefined)
      all.push(
        { condition: `${name} [${id}] turns positive`, towards: "Favourable" },
        { condition: `${name} [${id}] turns negative`, towards: "Cautious" },
      );
  for (const [id, name, good] of WATCHED_TRENDS)
    if (value(id) !== undefined)
      for (const verb of ["rises", "falls"] as const)
        all.push({
          condition: `${name} [${id}] ${verb} for two more quarters`,
          towards: verb === good ? "Favourable" : "Cautious",
        });
  return all.filter((c) => !alreadyHolds(pack, c.condition));
}

export const isOneSided = (v: Pick<Verdict, "what_would_change_view">) =>
  !(["Favourable", "Cautious"] as const).every((t) =>
    v.what_would_change_view.some((c) => c.towards === t),
  );

/** A lead this large in summed weights decides the stance. */
export const STANCE_LEAD = 3;
export const HIGH_CONFIDENCE_LEAD = 3;

/** Strength an argument citing only price facts may have. */
export const MARKET_CONTEXT_STRENGTH = 2;

/** Facts whose absence makes any verdict shaky. */
const KEY_FACTS =
  /^(?:P\/E|P\/B|Return on equity|ROCE|Return on capital|Operating margin|Net profit margin|Debt to equity|Revenue growth|Earnings growth|Gross NPA|Net NPA|Capital adequacy)/;

/** The official stance, confidence and totals, from the factor weights and the pack. */
export function decideVerdict(pack: DataPack, v: Verdict): Verdict {
  const total = (side: "bull" | "bear") =>
    v.decisive_factors
      .filter((f) => f.favours === side && !decidesOnMomentum(f.evidence))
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

/** How many times the Judge may rule on the same debate, and how many must agree. */
export const JUDGE_VOTES = 3;
const MAJORITY = 2;
/**
 * Leads that leave the first vote in doubt. A smaller one is plainly Neutral
 * and a bigger one plainly not, so either stands alone.
 */
export const REVOTE_LEADS = { from: 2, to: 4 };

/** Does this first vote need the other two? */
export function needsMoreVotes(first: Pick<Verdict, "scores">): boolean {
  const lead = Math.abs(first.scores.bull - first.scores.bear);
  return lead >= REVOTE_LEADS.from && lead <= REVOTE_LEADS.to;
}

export type CastVote = {
  verdict: Verdict;
  /** Failed checks left in the answer: fewest wins the right to be shown. */
  problems: number;
  warnings: boolean;
  checks?: StepVerification;
};

/**
 * One verdict from the Judge's votes: the majority stance, with the reasoning
 * of the cleanest vote that gave it. A split vote is borderline. Without a
 * majority the verdict is Neutral, unless the only vote was clear enough.
 */
export function publishVotes(votes: CastVote[]): {
  verdict: Verdict;
  chosen: number;
} {
  const [only] = votes;
  const majority =
    votes.length === 1 && !needsMoreVotes(only!.verdict)
      ? only!.verdict.stance
      : STANCES.find(
          (s) => votes.filter((v) => v.verdict.stance === s).length >= MAJORITY,
        );
  const stance = majority ?? "Neutral";
  const agreeing = votes.filter((v) => v.verdict.stance === stance);
  const best = (agreeing.length ? agreeing : votes).reduce((a, b) =>
    b.problems < a.problems ? b : a,
  );
  const borderline = !majority || agreeing.length < votes.length;
  const { confidence } = best.verdict;
  return {
    chosen: votes.indexOf(best),
    verdict: {
      ...best.verdict,
      stance,
      confidence: borderline && confidence === "high" ? "medium" : confidence,
      ...(borderline ? { borderline } : {}),
      judge_votes: votes.map((v): JudgeVote => ({
        ...v.verdict,
        warnings: v.warnings,
        problems: v.problems,
        ...(v.checks ? { checks: v.checks } : {}),
        ...(v === best ? { published: true } : {}),
      })),
    },
  };
}

/** Would this ruling change the published stance, if it is clear enough to? */
export const couldChange = (previous: Stance, v: Verdict) =>
  v.stance !== previous && v.confidence !== "low";

/** The stance on the page, and since when. `lean`: what the last refresh gave instead. */
export type Published = { stance: Stance; since: string; lean?: Stance };

/**
 * The verdict of a scheduled refresh. It changes the published stance if its
 * votes were unanimous and its confidence is medium or high, or if the refresh
 * before it leaned to the same new stance. Otherwise the previous stance stays,
 * at low confidence, with what this run gave beside it.
 */
export function holdStance(previous: Published, v: Verdict): Verdict {
  if (v.stance === previous.stance) return v;
  if (couldChange(previous.stance, v) && !v.borderline) return v;
  if (v.stance === previous.lean) return v;
  return {
    ...v,
    stance: previous.stance,
    confidence: "low",
    kept_stance: {
      lean: v.stance,
      confidence: v.confidence,
      since: previous.since,
    },
  };
}

/**
 * Apply today's stance, confidence and voting rules to a stored report's votes,
 * so a rule change needs no new model calls. Null for reports without votes.
 */
export function republish(
  pack: DataPack,
  stored: Verdict,
): { verdict: Verdict; checks?: StepVerification } | null {
  if (!stored.judge_votes?.length) return null;
  const votes = stored.judge_votes.map((vote): CastVote => {
    const { warnings, problems, checks, published, ...verdict } = vote;
    return {
      verdict: decideVerdict(pack, verdict),
      // The first v9.2 report stored only which vote had the fewest.
      problems: problems ?? (published ? 0 : 1),
      warnings,
      checks,
    };
  });
  const { verdict, chosen } = publishVotes(votes);
  const { stance, kept_stance } = stored;
  return {
    verdict: kept_stance
      ? holdStance({ stance, since: kept_stance.since }, verdict)
      : verdict,
    checks: votes[chosen]!.checks,
  };
}
