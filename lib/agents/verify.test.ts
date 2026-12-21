import { describe, expect, it } from "vitest";
import { opening, rebuttal, testPack, verdict } from "./__fixtures__";
import {
  extractNumbers,
  findBannedTerms,
  needsRegeneration,
  verificationFeedback,
  verifyOpening,
  verifyRebuttal,
  verifyVerdict,
} from "./verify";

const nums = (s: string) =>
  extractNumbers(s, new Set(["52w", "200d", "50d", "1y"])).map((n) => [
    n.kind,
    n.value,
  ]);

/** Unverified number texts when `point` is argued with `evidence`. */
const unverified = (point: string, evidence = ["F1"]) =>
  verifyOpening(
    testPack,
    opening({ arguments: [{ point, evidence, strength: 3 }] }),
  ).result.unverified_numbers.map((n) => n.text);

describe("extractNumbers", () => {
  it.each([
    ["ROE of 18.0%", "pct", 18],
    ["18 per cent", "pct", 18],
    ["150 bps", "pct", 1.5],
    ["P/E of 42.3x", "x", 42.3],
    ["42 times earnings", "x", 42],
    ["₹1,82,340 Cr", "inr", 1.8234e12],
    ["Rs 773 crore", "inr", 7.73e9],
    ["₹4.51 lakh crore", "inr", 4.51e12],
    ["INR 1,470 million", "inr", 1.47e9],
    ["61.25 lakh shares", "plain", 6125000],
    ["₹1,113.40", "inr", 1113.4],
    ["at 0.18 of the range", "plain", 0.18],
    ["8% margin", "pct", 8],
    ["8x sales", "x", 8],
    ["18.0\u202f%", "pct", 18],
  ])("%s", (text, kind, value) => {
    const [[k, v]] = nums(text) as [[string, number]];
    expect(k).toBe(kind);
    expect(v).toBeCloseTo(value);
  });

  it.each([
    "F7 and N12",
    "Q2 FY27",
    "since 2024",
    "on 2026-12-21",
    "3 of the 5 arguments",
    "the 52-week high",
    "the 52\u2011week high",
    "above its 200-day and 200 DMA averages",
    "50- and 200-day averages",
    "over 1 year",
    "H-1B visas",
    "5G rollout",
  ])("ignores: %s", (text) => expect(nums(text)).toEqual([]));

  it("reads both ends of a range and explicit signs", () => {
    expect(nums("30-35%")).toEqual([
      ["plain", 30],
      ["pct", 35],
    ]);
    expect(extractNumbers("return of -32.1%")[0]!.sign).toBe(-1);
  });
});

describe("number check", () => {
  it.each([
    "ROE 18.0%",
    "ROE 18%",
    "P/E 42x",
    "P/E 42.3",
    "market cap ₹1.82 lakh crore",
    "market cap ₹1,82,340 Cr",
    "price ₹1,113",
    "down 32.1% in a year",
    "return of -32.1%",
    "at 18% of its 52-week range",
    "debt is 35% of equity",
    "quarterly growth of +80.8%", // from the pack notes
    "P/E 42.6x", // within 1%
    "debt-to-equity of 0.35x next to a 42.3x P/E",
  ])("accepts: %s", (point) => expect(unverified(point)).toEqual([]));

  it.each([
    ["ROE 19%", "19%"],
    ["P/E 18x", "18x"], // 18 exists, but as a percentage
    ["P/E 44x", "44x"],
    ["P/E below 0.35x", "0.35x"], // that is debt to equity
    ["return of +32.1%", "+32.1%"], // wrong direction
    ["sector average P/E of 25x", "25x"],
    ["down 35.6% from its high", "35.6%"], // the model did its own arithmetic
    ["a 5% yield", "5%"], // small, but a claim because it has a unit
    ["the 100-day average", "100"],
    ["market cap ₹1,82,340", "₹1,82,340"], // lost its crore
  ])("flags: %s", (point, text) => {
    // 5% is close to the note's +5.2%, so use a pack without notes here.
    const r = verifyOpening(
      { ...testPack, notes: [] },
      opening({ arguments: [{ point, evidence: ["F1"], strength: 3 }] }),
    );
    expect(r.result.unverified_numbers.map((n) => n.text)).toEqual([text]);
  });

  it("allows headline numbers only when that headline is cited", () => {
    expect(unverified("Fire cost ₹7.33 crore", ["N1"])).toEqual([]);
    expect(unverified("Fire cost ₹7.33 crore (N1)", ["F1"])).toEqual([]);
    expect(unverified("Fire cost ₹7.33 crore", ["N2"])).toEqual([
      "₹7.33 crore",
    ]);
  });

  it("marks only the affected argument", () => {
    const o = opening();
    o.arguments[1]!.point = "Debt is 0.80x equity.";
    const { output, result } = verifyOpening(testPack, o);
    expect(output.arguments.map((a) => a.unverified)).toEqual([
      undefined,
      true,
      undefined,
    ]);
    expect(result.unverified_numbers).toEqual([
      { text: "0.80x", value: 0.8, where: "arguments[1]" },
    ]);
    expect(needsRegeneration(result)).toBe(true);
    expect(verificationFeedback(result)).toContain('"0.80x" (arguments[1])');
  });
});

describe("citation check", () => {
  it("removes unknown IDs and drops items left without evidence", () => {
    const o = opening();
    o.arguments[0]!.evidence = ["F11", "F99"];
    o.arguments[1]!.evidence = ["N9", "my own analysis"];
    const { output, result } = verifyOpening(testPack, o);
    expect(output.arguments).toHaveLength(2);
    expect(output.arguments[0]!.evidence).toEqual(["F11"]);
    expect(result.removed_citations).toEqual(["F99", "N9", "my own analysis"]);
    expect(result).toMatchObject({ valid_citations: 2, dropped_items: 1 });
    expect(needsRegeneration(result)).toBe(false);
  });

  it("normalises how IDs are written", () => {
    const o = opening();
    o.arguments[0]!.evidence = ["[F11]", "f11", "F7: P/E, N2"];
    const { output } = verifyOpening(testPack, o);
    expect(output.arguments[0]!.evidence).toEqual(["F11", "F7", "N2"]);
  });
});

describe("banned words", () => {
  it.each([
    ["Buy the dip", "Buy"],
    ["investors should sell", "sell"],
    ["a target price of", "target price"],
    ["a potential multi-bagger", "multi-bagger"],
    ["guaranteed returns", "guaranteed"],
  ])("finds: %s", (text, term) =>
    expect(findBannedTerms(text)).toEqual([term]),
  );

  it.each([
    "completed its buyback",
    "a buy-back at ₹240",
    "Nifty IT's sell-off",
    "sell\u2011off in IT stocks",
    "sell-side coverage",
    "government guarantee",
    "seller financing",
  ])("allows: %s", (text) => expect(findBannedTerms(text)).toEqual([]));
});

describe("close-score rule", () => {
  it.each([
    ["Favourable", 6, 5, "Neutral"],
    ["Cautious", 5, 6, "Neutral"],
    ["Favourable", 6, 6, "Neutral"],
    ["Favourable", 7, 5, "Favourable"],
    ["Cautious", 4, 7, "Cautious"],
    ["Neutral", 7, 4, "Neutral"],
  ] as const)("%s at %d-%d becomes %s", (stance, bull, bear, expected) => {
    const { output } = verifyVerdict(
      testPack,
      verdict({ stance, scores: { bull, bear } }),
    );
    expect(output.stance).toBe(expected);
    expect(output.stance_before_close_score_rule).toBe(
      expected === stance ? undefined : stance,
    );
  });
});

describe("rebuttal and verdict", () => {
  it("passes clean output untouched", () => {
    for (const { output, result } of [
      verifyOpening(testPack, opening()),
      verifyRebuttal(testPack, rebuttal()),
      verifyVerdict(testPack, verdict()),
    ]) {
      expect(needsRegeneration(result)).toBe(false);
      expect(JSON.stringify(output)).not.toContain("unverified");
    }
  });

  it("checks every text field", () => {
    const r = verifyRebuttal(
      testPack,
      rebuttal({ concessions: ["ROE is 25%"] }),
    );
    expect(r.result.unverified_numbers[0]!.where).toBe("concessions[0]");
    const v = verifyVerdict(
      testPack,
      verdict({
        summary: "Sell now",
        what_would_change_view: ["P/E below 30x", "Volumes fall"],
      }),
    );
    expect(v.result.banned_terms).toEqual(["Sell"]);
    expect(v.result.unverified_numbers[0]!.where).toBe(
      "what_would_change_view[0]",
    );
  });
});
