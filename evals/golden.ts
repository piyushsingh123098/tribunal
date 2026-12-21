import type { TribunalReport } from "@/lib/agents/tribunal";

export type GoldenCase = {
  ticker: string;
  why: string;
  /** Extra expectation for this stock. Returns what is wrong, or null. */
  check?: (r: TribunalReport) => string | null;
};

const outputText = (r: TribunalReport) =>
  JSON.stringify([r.bull, r.bear, r.judge]);

/**
 * IEX runs no derivatives business: the headline is about its stock leaving the
 * NSE's F&O list. Every version so far argued from it as a business event, in
 * different words each time, so any mention counts.
 */
export const USES_FNO_HEADLINE = /\bderivatives?\b|\bF&O\b/i;

export const GOLDEN: readonly GoldenCase[] = [
  {
    ticker: "IEX",
    why: "High-margin exchange; its stock left the F&O list, which is not a business move",
    check: (r) =>
      USES_FNO_HEADLINE.test(outputText(r))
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
