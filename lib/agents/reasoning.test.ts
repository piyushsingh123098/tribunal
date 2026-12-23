import { describe, expect, it } from "vitest";
import type { DataPack, Fact } from "@/lib/data/pack";
import { opening, testPack, verdict } from "./__fixtures__";
import {
  alreadyHolds,
  decidesOnMomentum,
  decideVerdict,
  isMomentumOnly,
  lacksValuationArgument,
  openConditions,
  needsMoreVotes,
  publishVotes,
  republish,
  summaryLacksValuation,
  uncomparedWords,
} from "./reasoning";
import type { Stance } from "./schemas";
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

  it("isn't rescued by a headline about the share price", () => {
    expect(decidesOnMomentum(["F21", "F24", "F25", "N1"])).toBe(true);
    expect(decidesOnMomentum(["F21", "NOTE1"])).toBe(true);
    expect(decidesOnMomentum(["F21", "F18", "N1"])).toBe(false);
    expect(decidesOnMomentum(["N1"])).toBe(false); // business news alone is fine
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
  const decide = (
    pack: DataPack,
    factors: ReturnType<typeof factor>[],
    judge_stance: "Favourable" | "Neutral" | "Cautious" = "Neutral",
  ) =>
    decideVerdict(pack, verdict({ decisive_factors: factors, judge_stance }));

  it("publishes the weights' stance when the Judge agrees", () => {
    const v = decide(
      quiet,
      [factor("bull", 3), factor("bull", 2), factor("bear", 1)],
      "Favourable",
    );
    expect(v).toMatchObject({
      stance: "Favourable",
      weight_stance: "Favourable",
      judge_stance: "Favourable",
      scores: { bull: 5, bear: 1 },
      confidence: "high",
    });
  });

  it("publishes Neutral, at most medium, when they disagree", () => {
    const v = decide(
      quiet,
      [factor("bull", 3), factor("bull", 2), factor("bear", 1)],
      "Neutral",
    );
    expect(v).toMatchObject({
      stance: "Neutral",
      weight_stance: "Favourable",
      judge_stance: "Neutral",
      confidence: "medium",
    });
  });

  it("needs a lead of 3", () => {
    const two = decide(
      quiet,
      [factor("bull", 3), factor("bear", 2), factor("bull", 1)],
      "Favourable",
    );
    expect(two).toMatchObject({ weight_stance: "Neutral", stance: "Neutral" }); // 4 vs 2
    const cautious = decide(
      quiet,
      [factor("bear", 3), factor("bear", 1), factor("bull", 1)],
      "Cautious",
    );
    expect(cautious).toMatchObject({ stance: "Cautious", confidence: "high" }); // 1 vs 4
  });

  it("is low on a near tie", () => {
    expect(
      decide(quiet, [factor("bull", 2), factor("bear", 3), factor("bull", 2)]),
    ).toMatchObject({ stance: "Neutral", confidence: "low" }); // 4 vs 3
  });

  it("is never high with notes or missing data, and low with a key fact missing", () => {
    const strong = [factor("bull", 3), factor("bull", 3), factor("bear", 1)];
    const fav = (pack: DataPack) =>
      decide(pack, strong, "Favourable").confidence;
    expect(fav({ ...quiet, notes: ["a caveat"] })).toBe("medium");
    expect(fav(testPack)).toBe("medium"); // EV/EBITDA isn't key
    expect(
      fav({
        ...quiet,
        missing: [
          "Earnings growth (latest quarter, YoY) (implausible source value, excluded)",
        ],
      }),
    ).toBe("low");
  });
});

describe("balanced factors", () => {
  it("sends back a verdict whose factors all favour one side", () => {
    const one = verdict({
      decisive_factors: [
        factor("bull", 3),
        factor("bull", 2),
        factor("bull", 1),
      ],
    });
    const { result } = verifyVerdict(quiet, one);
    expect(result.unbalanced_factors).toBe(true);
    expect(needsRegeneration(result)).toBe(true);
    expect(verificationFeedback(result)).toContain(
      "strongest point against your stance",
    );
    expect(
      verifyVerdict(quiet, verdict()).result.unbalanced_factors,
    ).toBeUndefined();
  });
});

describe("market context", () => {
  it("caps a price-only argument at strength 2 and labels it, without a redo", () => {
    const o = opening();
    o.arguments.push({
      point: "The 1-year return is -32.1%.",
      evidence: ["F21"],
      strength: 4,
    });
    const { output, result } = verifyOpening(testPack, o);
    expect(output.arguments[3]).toMatchObject({
      strength: 2,
      market_context: true,
    });
    expect(output.arguments[0]!.market_context).toBeUndefined();
    expect(needsRegeneration(result)).toBe(false);
  });
});

describe("note IDs", () => {
  it("accepts NOTE1 as a citation", () => {
    const o = opening();
    o.arguments[1]!.evidence = ["NOTE1", "NOTE9"];
    const { output, result } = verifyOpening(testPack, o);
    expect(output.arguments[1]!.evidence).toEqual(["NOTE1"]);
    expect(result.removed_citations).toEqual(["NOTE9"]);
    expect(result.dropped_items).toBe(0);
  });
});

describe("conditions to pick from", () => {
  const fact = (id: string, value: number): Fact => ({
    ...testPack.facts.find((f) => f.id === "F11")!,
    id,
    value,
    display: `${(value * 100).toFixed(1)}%`,
  });
  const pack = (facts: Fact[]): DataPack => ({ ...testPack, facts });
  // IEX on 2026-12-23.
  const iex = pack([
    fact("F11", 0.386),
    fact("F12", 0.457),
    fact("F13", 0.84),
    fact("F17", 0.107),
    fact("F18", 0.122),
    fact("F34", 0.146),
    fact("F35", 0.149),
  ]);

  it("lists only what isn't true yet, with an option each way", () => {
    const list = openConditions(iex);
    const texts = list.map((c) => c.condition);
    expect(texts).toContain("ROCE [F12] falls below ROE [F11]");
    expect(texts).not.toContain("ROCE [F12] rises above ROE [F11]");
    expect(texts).not.toContain("Earnings growth [F35] turns positive");
    for (const c of list) expect(alreadyHolds(iex, c.condition)).toBeNull();
    expect(new Set(list.map((c) => c.towards)).size).toBe(2);
  });

  it("offers only conditions the checks accept", () => {
    const what_would_change_view = openConditions(iex);
    const { result } = verifyVerdict(iex, verdict({ what_would_change_view }));
    expect(result.weak_conditions).toEqual([]);
    expect(result.met_conditions).toEqual([]);
    expect(
      [
        ...result.unverified_numbers,
        ...result.qualifier_mismatches,
        ...result.uncompared_words,
      ].filter((x) => x.where.startsWith("what_would_change_view")),
    ).toEqual([]);
  });

  it("skips facts the pack doesn't have", () => {
    expect(
      openConditions(pack([fact("F34", 0.1)])).map((c) => c.condition),
    ).toEqual(["Revenue growth [F34] turns negative"]);
  });

  it("rejects comparisons that can't cross", () => {
    const { result } = verifyVerdict(
      testPack,
      verdict({
        what_would_change_view: [
          {
            condition: "Net NPA [F28] rises above gross NPA [F27]",
            towards: "Cautious",
          },
        ],
      }),
    );
    expect(result.weak_conditions).toHaveLength(1);
  });
});

describe("the Judge's votes", () => {
  const vote = (
    stance: Stance,
    bull: number,
    bear: number,
    problems = 0,
    confidence: "low" | "medium" | "high" = "medium",
  ) => ({
    verdict: verdict({ stance, scores: { bull, bear }, confidence }),
    problems,
    warnings: problems > 0,
  });

  it("publishes the majority, with the cleanest agreeing vote's reasoning", () => {
    const { verdict: v, chosen } = publishVotes([
      vote("Favourable", 5, 1, 2),
      vote("Neutral", 3, 3),
      vote("Favourable", 6, 1, 0, "high"),
    ]);
    expect(chosen).toBe(2);
    // 2 to 1 publishes the majority, marked borderline and never high.
    expect(v).toMatchObject({
      stance: "Favourable",
      confidence: "medium",
      borderline: true,
    });
    expect(v.judge_votes!.map((x) => [x.stance, x.published])).toEqual([
      ["Favourable", undefined],
      ["Neutral", undefined],
      ["Favourable", true],
    ]);
  });

  it("is Neutral and borderline without a majority", () => {
    const { verdict: v, chosen } = publishVotes([
      vote("Favourable", 5, 1),
      vote("Cautious", 1, 5),
      vote("Neutral", 3, 2, 4),
    ]);
    expect(chosen).toBe(2); // the vote that argues for Neutral
    expect(v).toMatchObject({ stance: "Neutral", borderline: true });
  });

  it("lets a lead of exactly the threshold decide when all votes agree", () => {
    const { verdict: v } = publishVotes([
      vote("Cautious", 2, 5, 0, "high"),
      vote("Cautious", 2, 5, 0, "high"),
      vote("Cautious", 2, 5, 0, "high"),
    ]);
    expect(v).toMatchObject({ stance: "Cautious", confidence: "high" });
    expect(v.borderline).toBeUndefined();
  });

  it("lets a single vote stand only when its lead is clear, either way", () => {
    const more = (bull: number, bear: number) =>
      needsMoreVotes({ scores: { bull, bear } });
    expect([more(3, 3), more(3, 2)]).toEqual([false, false]);
    expect([more(4, 2), more(2, 5), more(1, 5)]).toEqual([true, true, true]);
    expect(more(6, 1)).toBe(false);
    const level = publishVotes([vote("Neutral", 3, 2)]).verdict;
    expect(level.stance).toBe("Neutral");
    expect(level.borderline).toBeUndefined();
    const clear = publishVotes([vote("Favourable", 6, 1)]).verdict;
    expect(clear.stance).toBe("Favourable");
    expect(clear.borderline).toBeUndefined();
    expect(publishVotes([vote("Favourable", 4, 1)]).verdict).toMatchObject({
      stance: "Neutral",
      borderline: true,
    });
  });

  it("works the stance out again from the stored votes alone", () => {
    const ruled = (bull: 1 | 2 | 3, bear: 1 | 2 | 3) => {
      const v = verdict({ judge_stance: "Neutral" });
      v.decisive_factors[0]!.weight = bull;
      v.decisive_factors[1]!.weight = bear;
      return { verdict: decideVerdict(testPack, v), warnings: false };
    };
    const { verdict: v } = publishVotes([
      { ...ruled(3, 3), problems: 1 },
      { ...ruled(3, 2), problems: 0 },
      { ...ruled(2, 3), problems: 2 },
    ]);
    // What a rule change would leave behind: right votes, outdated results.
    const stale = JSON.parse(JSON.stringify(v)) as typeof v;
    stale.stance = "Cautious";
    stale.judge_votes!.forEach((x) => (x.stance = "Cautious"));
    expect(republish(testPack, stale)!.verdict).toEqual(v);
    expect(republish(testPack, verdict())).toBeNull();
  });
});
