import type { DataPack, Fact, FactUnit } from "@/lib/data/pack";
import type { Opening, Rebuttal, Stance, Verdict } from "./schemas";

const fact = (
  id: string,
  label: string,
  value: number,
  unit: FactUnit,
  display: string,
): Fact => ({
  id,
  label,
  value,
  unit,
  display,
  source: "yahoo",
  asOf: "2026-12-21",
});

/** A small pack with one fact of every display format. */
export const testPack: DataPack = {
  ticker: "TEST.NS",
  name: "Test Limited",
  sector: "Energy",
  industry: "Utilities",
  asOf: "2026-12-21",
  notes: [
    "Quarterly revenue growth (+80.8%) differs sharply from full-year growth (+5.2%).",
  ],
  facts: [
    fact("F1", "Price", 1113.4, "INR", "₹1,113.40"),
    fact("F4", "52-week high", 1728, "INR", "₹1,728.00"),
    fact("F6", "Market cap", 1.8234e12, "INR", "₹1,82,340 Cr"),
    fact("F7", "P/E ratio (trailing)", 42.31, "x", "42.3x"),
    fact("F11", "Return on equity (ROE)", 0.18, "%", "18.0%"),
    fact("F15", "Debt to equity", 0.35, "x", "0.35x"),
    fact("F16", "Current ratio", 1.97, "ratio", "1.97"),
    fact("F21", "1-year return", -0.321, "%", "-32.1%"),
    fact("F23", "200-day moving average", 1150.98, "INR", "₹1,150.98"),
    fact("F22", "50-day moving average", 1142.9, "INR", "₹1,142.90"),
    fact(
      "F26",
      "Position in 52-week range (0 = low, 1 = high)",
      0.18,
      "ratio",
      "0.18",
    ),
  ],
  news: [
    {
      id: "N1",
      headline: "Test Ltd reports ₹7.33 crore inventory loss from fire",
      source: "Mint",
      sourcesCount: 1,
      date: "2026-12-20",
      url: "https://example.com/1",
    },
    {
      id: "N2",
      headline: "Test Ltd volumes rise 12% in November",
      source: "ET",
      sourcesCount: 1,
      date: "2026-12-19",
      url: "https://example.com/2",
    },
  ],
  missing: ["EV/EBITDA (implausible source value, excluded)"],
};

export const opening = (over: Partial<Opening> = {}): Opening => ({
  thesis: "A profitable utility at a full price.",
  arguments: [
    {
      point: "ROE of 18.0% supports a P/E of 42.3x.",
      evidence: ["F11", "F7"],
      strength: 4,
    },
    { point: "Debt is low at 0.35x equity.", evidence: ["F15"], strength: 3 },
    { point: "Volumes rose 12% in November.", evidence: ["N2"], strength: 2 },
  ],
  weakest_point_of_own_case: "The P/E of 42.3x is high.",
  confidence: "medium",
  ...over,
});

export const rebuttal = (over: Partial<Rebuttal> = {}): Rebuttal => ({
  rebuttals: [
    {
      target_argument: 0,
      counter: "The P/E is already 42.3x.",
      evidence: ["F7"],
    },
    {
      target_argument: 2,
      counter: "One month proves little.",
      evidence: ["N2"],
    },
  ],
  concessions: ["Debt is low."],
  ...over,
});

export const verdict = (over: Partial<Verdict> = {}): Verdict => ({
  // What code sets from the weights below: bull 3 + 1 against bear 2, a lead
  // of 2, gives Neutral, and the Judge agrees.
  stance: "Neutral",
  weight_stance: "Neutral",
  judge_stance: "Neutral",
  confidence: "medium",
  summary: "Good returns, but a P/E of 42.3x leaves little room.",
  decisive_factors: [
    {
      factor: "ROE of 18.0%",
      favours: "bull",
      evidence: ["F11"],
      rebuttal_effect: "failed",
      why_it_stands: "The rebuttal cited no evidence against it.",
      weight: 3,
    },
    {
      factor: "P/E of 42.3x",
      favours: "bear",
      evidence: ["F7"],
      rebuttal_effect: "weakened",
      why_it_stands: "Growth explains part of it, not all.",
      weight: 2,
    },
    {
      factor: "Low debt",
      favours: "bull",
      evidence: ["F15"],
      rebuttal_effect: "not_answered",
      why_it_stands: "The Bear never addressed it.",
      weight: 1,
    },
  ],
  scores: { bull: 4, bear: 2 },
  what_would_change_view: [
    {
      condition: "ROE [F11] keeps rising for two more quarters",
      towards: "Favourable",
    },
    {
      condition: "Debt to equity [F15] rises above the current ratio [F16]",
      towards: "Cautious",
    },
  ],
  data_limitations: ["EV/EBITDA is missing"],
  ...over,
});

type Weight = 0 | 1 | 2 | 3;

/**
 * The Judge's answer as the model writes it, on a debate of two `opening()`s:
 * one weight for each argument. The default is a lead of 2: Neutral, in doubt.
 */
export const ruling = (
  stance: Stance = "Neutral",
  bull: Weight[] = [3, 1, 0],
  bear: Weight[] = [2, 0, 0],
) => ({
  stance,
  summary: verdict().summary,
  weights: [
    ...bull.map((weight, argument) => ({
      side: "bull",
      argument,
      rebuttal_effect: "failed",
      why_it_stands: "The rebuttal cited no evidence against it.",
      weight,
    })),
    ...bear.map((weight, argument) => ({
      side: "bear",
      argument,
      rebuttal_effect: "weakened",
      why_it_stands: "Growth explains part of it, not all.",
      weight,
    })),
  ],
  what_would_change_view: verdict().what_would_change_view,
  data_limitations: verdict().data_limitations,
});
