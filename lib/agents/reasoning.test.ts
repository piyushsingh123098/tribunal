import { describe, expect, it } from "vitest";
import type { DataPack, Fact } from "@/lib/data/pack";
import { opening, testPack, verdict } from "./__fixtures__";
import {
  decideVerdict,
  isMomentumOnly,
  lacksValuationArgument,
  summaryLacksValuation,
  uncomparedWords,
} from "./reasoning";
import {
  needsRegeneration,
  verificationFeedback,
  verifyOpening,
  verifyVerdict,
} from "./verify";

const factor = (
  favours: "bull" | "bear",
  weight: 1 | 2 | 3,
  evidence = ["F11"],
) => ({
  factor: "x",
  favours,
  evidence,
  rebuttal_effect: "failed" as const,
  why_it_stands: "y",
  weight,
});
const quiet: DataPack = { ...testPack, notes: [], missing: [] };

describe("momentum", () => {
  it("flags a factor citing only price facts", () => {
    expect(isMomentumOnly(["F21", "F26"])).toBe(true);
    expect(isMomentumOnly(["F1", "F5"])).toBe(true);
    expect(isMomentumOnly(["F21", "F18"])).toBe(false);
  });

  it("sends such a factor back and gives it no weight", () => {
    const v = verdict({
      decisive_factors: [
        factor("bull", 2),
        factor("bear", 3, ["F21", "F26"]),
        factor("bull", 1),
      ],
    });
    const { output, result } = verifyVerdict(quiet, v);
    expect(result.momentum_factors).toEqual(["decisive_factors[1]"]);
    expect(needsRegeneration(result)).toBe(true);
    expect(output.scores).toEqual({ bull: 3, bear: 0 });
  });
});

describe("valuation", () => {
  it("needs an argument comparing a multiple with returns or growth", () => {
    const o = opening();
    expect(lacksValuationArgument(testPack, o)).toBe(false);
    const without = opening({
      arguments: o.arguments.map((a) => ({ ...a, evidence: ["F11"] })),
    });
    expect(lacksValuationArgument(testPack, without)).toBe(true);
    const r = verifyOpening(testPack, without).result;
    expect(r.missing_valuation).toEqual(["arguments"]);
    expect(verificationFeedback(r)).toContain("No argument is about valuation");
  });

  it("asks a bank for P/B against ROE", () => {
    const f = (id: string): Fact => ({ ...testPack.facts[0]!, id });
    const bank: DataPack = {
      ...testPack,
      facts: [f("F7"), f("F8"), f("F11"), f("F28")],
    };
    const arg = (evidence: string[]) =>
      opening({ arguments: [{ point: "x", evidence, strength: 3 }] });
    expect(lacksValuationArgument(bank, arg(["F7", "F11"]))).toBe(true);
    expect(lacksValuationArgument(bank, arg(["F8", "F11"]))).toBe(false);
  });

  it("skips the rule when the pack has no multiple", () => {
    const none = {
      ...testPack,
      facts: testPack.facts.filter((x) => x.id !== "F7"),
    };
    expect(lacksValuationArgument(none, opening({ arguments: [] }))).toBe(
      false,
    );
  });

  it("needs a valuation view in the Judge's summary", () => {
    expect(summaryLacksValuation("Strong returns and low debt.")).toBe(true);
    expect(summaryLacksValuation("A P/E of 42.3x is fair for 18.0% ROE.")).toBe(
      false,
    );
    expect(summaryLacksValuation("The valuation looks stretched.")).toBe(false);
  });
});

describe("comparison words", () => {
  it.each([
    ["Margins are thin.", ["F13"]],
    ["An elite ROE of 30.0%.", ["F11"]],
    ["The stock looks expensive.", undefined],
    ["Historically strong returns at 18.0%.", undefined],
  ] as [string, string[] | undefined][])("flags: %s", (text, ev) =>
    expect(uncomparedWords(text, ev).length).toBeGreaterThan(0),
  );

  it.each([
    ["A P/E of 42.3x looks expensive against ROE of 18.0%.", ["F7", "F11"]],
    ["Expensive: P/E 42.3x [F7] against ROE 18.0% [F11].", undefined],
    [
      "Margins look thin, though the pack has no peer or history data.",
      ["F13"],
    ],
    ["Profit rose 12%.", ["F18"]],
  ] as [string, string[] | undefined][])("accepts: %s", (text, ev) =>
    expect(uncomparedWords(text, ev)).toEqual([]),
  );
});

describe("decideVerdict", () => {
  const decide = (pack: DataPack, factors: ReturnType<typeof factor>[]) =>
    decideVerdict(pack, verdict({ decisive_factors: factors }));

  it("sets the stance from summed weights and keeps the Judge's call", () => {
    const v = decide(quiet, [
      factor("bull", 3),
      factor("bull", 2),
      factor("bear", 1),
    ]);
    expect(v).toMatchObject({
      stance: "Favourable",
      judge_stance: "Neutral",
      scores: { bull: 5, bear: 1 },
      confidence: "high",
    });
  });

  it("calls a lead of one Neutral with low confidence", () => {
    const v = decide(quiet, [
      factor("bull", 3),
      factor("bear", 2),
      factor("bull", 1),
    ]);
    expect(v.stance).toBe("Favourable"); // 4 vs 2
    const tie = decide(quiet, [
      factor("bull", 2),
      factor("bear", 3),
      factor("bull", 2),
    ]);
    expect(tie).toMatchObject({ stance: "Neutral", confidence: "low" }); // 4 vs 3
  });

  it("is Cautious when the bear leads by two", () => {
    expect(
      decide(quiet, [factor("bear", 3), factor("bear", 1), factor("bull", 2)])
        .stance,
    ).toBe("Cautious");
  });

  it("is never high with notes or missing data, and low with a key fact missing", () => {
    const strong = [factor("bull", 3), factor("bull", 3), factor("bear", 1)];
    expect(decide({ ...quiet, notes: ["a caveat"] }, strong).confidence).toBe(
      "medium",
    );
    expect(decide(testPack, strong).confidence).toBe("medium"); // EV/EBITDA isn't key
    expect(
      decide(
        {
          ...quiet,
          missing: [
            "Earnings growth (latest quarter, YoY) (implausible source value, excluded)",
          ],
        },
        strong,
      ).confidence,
    ).toBe("low");
  });
});
