import { describe, expect, it } from "vitest";
import type { DataPack, Fact } from "@/lib/data/pack";
import { opening, testPack } from "./__fixtures__";
import { wrongComparisons } from "./comparisons";
import {
  needsRegeneration,
  verificationFeedback,
  verifyOpening,
} from "./verify";

const base = testPack.facts[0]!;
const pct = (id: string, label: string, value: number): Fact => ({
  ...base,
  id,
  label,
  value,
  unit: "%",
  display: `${(value * 100).toFixed(1)}%`,
});
/** IEX on 2026-12-23. */
const iex: DataPack = {
  ...testPack,
  facts: [
    { ...base, id: "F1", label: "Price", value: 110 },
    { ...base, id: "F23", label: "200-day moving average", value: 125 },
    {
      ...base,
      id: "F7",
      label: "P/E ratio (trailing)",
      value: 18.3,
      unit: "x",
    },
    { ...base, id: "F8", label: "P/B ratio", value: 6.6, unit: "x" },
    pct("F36", "Earnings yield (1/P/E)", 0.0546),
    pct("F11", "Return on equity (ROE)", 0.386),
    pct("F12", "ROCE (FY26)", 0.457),
    pct("F13", "Operating margin", 0.84),
    pct("F14", "Net profit margin", 0.666),
    pct("F17", "Revenue growth (latest quarter, YoY)", 0.107),
    pct("F18", "Earnings growth (latest quarter, YoY)", 0.122),
    pct("F34", "Revenue growth (FY26 vs FY25)", 0.146),
    pct("F35", "Earnings growth (FY26 vs FY25)", 0.149),
  ],
};

describe("wrongComparisons", () => {
  // The Bull and a Judge vote in IEX's third stability run of 2026-12-24.
  const RUN_3 = [
    "Valuation is attractive: P/E 18.3x versus ROE 38.6% (and ROCE 45.7%) implies earnings yield far exceeds return on capital, suggesting the market is pricing the stock below its earnings power.",
    "ROE of 38.6% and ROCE of 45.7% versus a trailing P/E of 18.3x suggest earnings yield far exceeds return on capital",
  ];
  it.each(RUN_3)("catches IEX run 3: %s", (text) => {
    expect(wrongComparisons(iex, text, ["F7", "F11", "F12"])).toEqual([
      {
        text: "earnings yield far exceeds return on capital",
        now: "Earnings yield (1/P/E) 5.5%, ROCE (FY26) 45.7%",
      },
    ]);
  });

  it.each([
    "ROCE of 45.7% is below ROE of 38.6%",
    "The operating margin is lower than the net profit margin",
    "Revenue growth outpaces earnings growth", // both quarterly and annual say no
    "Its share price sits above the 200-day moving average",
    "ROE, at 38.6%, is higher than its ROCE",
    "net margin exceeds the 84.0% operating margin",
  ])("catches: %s", (text) =>
    expect(wrongComparisons(iex, text)).toHaveLength(1),
  );

  it.each([
    "ROE of 38.6% and ROCE of 45.7% far exceed the earnings yield implied by a P/E of 18.3x",
    "ROCE [F12] is above ROE [F11]",
    "Earnings growth of 14.9% is higher than revenue growth of 14.6%",
    "The share price is below its 200-day moving average",
    // Different units, so there is no direction to check.
    "The P/E of 18.3x is higher than its earnings growth",
    "ROE far exceeds the P/B of 6.6x",
    // Not a plain statement about today.
    "ROE does not exceed ROCE and never did",
    "If ROE exceeds ROCE, the view would change",
    "ROE should be higher than ROCE by next year",
    "ROE fell more than ROCE",
    "A P/E higher than ROE would justify",
    // The second metric is scaled, averaged or not the thing compared.
    "ROE is more than half of ROCE",
    "ROE is above the sector average ROCE",
    "Net margin outpaces organic revenue growth and adjusted ROE",
    "Strong ROE more than offsets the lower ROCE",
    "ROE is more than 38%, and ROCE is higher",
    "Above-average ROE meets a high ROCE",
    // One of the two readings holds.
    "Quarterly earnings growth is below revenue growth",
  ])("leaves alone: %s", (text) =>
    expect(wrongComparisons(iex, text)).toEqual([]),
  );

  it("says nothing about a metric the pack doesn't have", () => {
    const text = "Earnings yield exceeds ROE";
    expect(wrongComparisons(testPack, text)).toEqual([]);
  });

  it("sends the argument back once with today's figures, then flags it", () => {
    const o = opening();
    o.arguments[0] = {
      point: "Its earnings yield far exceeds return on capital.",
      evidence: ["F7", "F12"],
      strength: 5,
    };
    const { output, result } = verifyOpening(iex, o);
    expect(needsRegeneration(result)).toBe(true);
    expect(verificationFeedback(result)).toContain(
      'the wrong way round: "earnings yield far exceeds return on capital" in arguments[0], but today it is Earnings yield (1/P/E) 5.5%, ROCE (FY26) 45.7%',
    );
    expect(output.arguments[0]!.unverified).toBe(true);
  });
});
