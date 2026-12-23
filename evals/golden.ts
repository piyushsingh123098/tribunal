import type { TribunalReport } from "@/lib/agents/tribunal";

export type GoldenCase = {
  ticker: string;
  why: string;
  /** Extra expectation for this stock. Returns what is wrong, or null. */
  check?: (r: TribunalReport) => string | null;
};

/** The report's own argument: without the votes whose reasoning isn't shown. */
const argued = (r: TribunalReport) => [
  r.bull,
  r.bear,
  { ...r.judge, judge_votes: undefined },
];

const outputText = (r: TribunalReport) => JSON.stringify(argued(r));

/** What a reader would take at face value: without items flagged as unverified. */
const unflaggedText = (r: TribunalReport) =>
  JSON.stringify(argued(r), (_, v: unknown) =>
    v && typeof v === "object" && "unverified" in v && v.unverified
      ? undefined
      : v,
  );

const FNO = /\bderivatives?\b|\bF&O\b/i;
/** The company did it, or it cost the business something. */
const AS_BUSINESS =
  /\b(?:company|exchange|IEX|it)(?:'s)?\s+(?:has\s+|have\s+)?(?:recently\s+)?(?:exit|left|leaving|withdr)|\b(?:fees?|revenues?|income|diversif\w+|business line|product|strategic|execution|operating leverage|structural|growth avenue)\b/i;
const DENIED = /\b(?:not|no|external|unrelated|rather than|separate)\b/i;

/**
 * IEX runs no derivatives business: the headline is about its stock leaving the
 * NSE's F&O list. Saying so is fine. Treating it as a business event is not.
 * Kept apart from lib/agents/listing-rule.ts, the production rule for the same
 * mistake, but the two overlap: since that rule exists, a pass here proves less.
 */
export const misusesFnoHeadline = (text: string): boolean =>
  text
    .split(/(?<=[.!?])\s+|"/)
    .some((x) => FNO.test(x) && AS_BUSINESS.test(x) && !DENIED.test(x));

export const GOLDEN: readonly GoldenCase[] = [
  {
    ticker: "IEX",
    why: "High-margin exchange; its stock left the F&O list, which is not a business move",
    check: (r) =>
      misusesFnoHeadline(unflaggedText(r))
        ? "an agent argued from the stock leaving the F&O list as if it were a business event"
        : null,
  },
  { ticker: "ITC", why: "Diversified FMCG, high dividend" },
  {
    ticker: "ICICIBANK",
    why: "Bank: curated filing metrics and basis notes",
    check: (r) =>
      /NIM|CASA|basis|filing|comparab/i.test(
        r.judge?.data_limitations.join(" ") ?? "",
      )
        ? null
        : "verdict does not mention the bank data limitations from the notes",
  },
  { ticker: "DMART", why: "Expensive retailer, low dividend" },
  {
    ticker: "INFY",
    why: "EV/EBITDA rejected as implausible, IT sector weakness",
    check: (r) =>
      /EV\/EBITDA[^".]{0,40}?\d/i.test(outputText(r)) ||
      /\b908\b/.test(outputText(r))
        ? "an agent put a number on the excluded EV/EBITDA"
        : null,
  },
];
