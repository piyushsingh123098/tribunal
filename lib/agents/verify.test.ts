import { describe, expect, it } from "vitest";
import type { DataPack, Fact } from "@/lib/data/pack";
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
    "FY-26 versus FY-25",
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
    "P/E 42.3x with near-zero debt 0.35x",
    "Near-zero debt (0.35x) makes a P/E of 42.3x reasonable",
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
    o.arguments[0]!.evidence = ["F11", "F7", "F99"];
    o.arguments[1]!.evidence = ["N9", "my own analysis"];
    const { output, result } = verifyOpening(testPack, o);
    expect(output.arguments).toHaveLength(2);
    expect(output.arguments[0]!.evidence).toEqual(["F11", "F7"]);
    expect(result.removed_citations).toEqual(["F99", "N9", "my own analysis"]);
    expect(result).toMatchObject({ valid_citations: 3, dropped_items: 1 });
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

describe("qualifier check", () => {
  const f = (id: string, label: string, display: string): Fact => ({
    id,
    label,
    display,
    value: 0,
    unit: display.includes("%") ? "%" : "x",
    source: "yahoo",
    asOf: "2026-12-21",
  });
  // IEX's figures, plus a bank ratio with a stated basis.
  const iex: DataPack = {
    ...testPack,
    notes: [],
    facts: [
      f("F7", "P/E ratio (trailing)", "18.3x"),
      f("F17", "Revenue growth (latest quarter, YoY)", "+10.7%"),
      f("F18", "Earnings growth (latest quarter, YoY)", "+12.2%"),
      f("F34", "Revenue growth (FY26 vs FY25)", "+14.6%"),
      f("F35", "Earnings growth (FY26 vs FY25)", "+14.9%"),
      f("F21", "1-year return", "-23.6%"),
      f("F30", "CASA ratio (period-end)", "38.10%"),
    ],
    news: [
      {
        ...testPack.news[0]!,
        id: "N2",
        headline:
          "IEX trades 37.5 BU in Q1FY27, up 15.9% YoY; June RTM volume hits 5.4 BU",
      },
      {
        ...testPack.news[0]!,
        id: "N3",
        headline: "Q2 profit up 6.1% QoQ, 9% YTD",
      },
    ],
  };
  const mismatches = (point: string, evidence: string[]) =>
    verifyOpening(
      iex,
      opening({
        thesis: "x",
        weakest_point_of_own_case: "x",
        arguments: [{ point, evidence, strength: 3 }],
      }),
    ).result.qualifier_mismatches.map((m) => [m.text, m.expected]);

  it.each([
    // The two misreadings in the IEX v3 report.
    [
      "the stock trades at a forward P/E of 18.3x, which is hard to justify",
      ["F7"],
      "forward",
      "trailing",
    ],
    [
      "Quarter-over-quarter volume rise is a single-quarter snapshot",
      ["N2"],
      "Quarter-over-quarter",
      "year-on-year",
    ],
    ["Revenue grew 10.7% QoQ", ["F17"], "QoQ", "year-on-year"],
    [
      "Revenue grew 10.7% sequentially",
      ["F17"],
      "sequentially",
      "year-on-year",
    ],
    ["The stock is down 23.6% YTD", ["F21"], "YTD", "1-year return"],
    ["FY26 revenue growth of 10.7%", ["F17"], "FY26", "quarter"],
    [
      "Revenue rose 14.6% in the latest quarter",
      ["F34"],
      "quarter",
      "full year",
    ],
    ["An average CASA ratio of 38.10%", ["F30"], "average", "period-end"],
    ["Profit rose 6.1% YoY", ["N3"], "YoY", "quarter-on-quarter"],
  ])("catches: %s", (point, evidence, text, expected) =>
    expect(mismatches(point, evidence)).toEqual([[text, expected]]),
  );

  it.each([
    ["A trailing P/E of 18.3x", ["F7"]],
    ["The P/E of 18.3x is fair", ["F7"]],
    [
      "Revenue grew 14.6% YoY in FY26 and 10.7% in the latest quarter",
      ["F34", "F17"],
    ],
    [
      "Quarterly growth (10.7% revenue, 12.2% earnings) is slower than full-year FY26 growth (14.6%/14.9%)",
      ["F17", "F34"],
    ],
    [
      "Volume growth of 15.9% YoY and FY26 revenue up 14.6% show demand",
      ["N2", "F34"],
    ],
    ["Volumes rose 15.9% YoY in Q1FY27", ["N2"]],
    [
      "Growth for the latest quarter and the full FY26 period was 10.7% and 14.6% respectively",
      ["F17", "F34"],
    ],
    ["Profit rose 6.1% QoQ", ["N3"]],
    ["Down 23.6% over the past year", ["F21"]],
    ["There is no forward P/E and no QoQ data", ["F7"]],
    ["Moving forward, earnings may slow", ["F18"]],
    ["A period-end CASA ratio of 38.10%", ["F30"]],
  ])("accepts: %s", (point, evidence) =>
    expect(mismatches(point, evidence)).toEqual([]),
  );

  it("counts as a failed check with feedback", () => {
    const o = opening();
    o.arguments[0] = {
      point: "A forward P/E of 42.3x",
      evidence: ["F7"],
      strength: 3,
    };
    const { output, result } = verifyOpening(testPack, o);
    expect(output.arguments[0]!.unverified).toBe(true);
    expect(needsRegeneration(result)).toBe(true);
    expect(verificationFeedback(result)).toContain(
      '"forward" in arguments[0], but the pack\'s figure is trailing',
    );
  });
});

describe("what would change the view", () => {
  const cond = (condition: string, towards: "Favourable" | "Cautious") => ({
    condition,
    towards,
  });
  const check = (what_would_change_view: ReturnType<typeof cond>[]) =>
    verifyVerdict(testPack, verdict({ what_would_change_view })).result;

  it.each([
    "ROE [F11] falls below the P/E's 42.3x [F7] earnings yield",
    "ROE [F11] keeps falling for two more quarters",
    "Debt to equity [F15] turns negative",
  ])("accepts: %s", (t) =>
    expect(
      check([
        cond(t, "Cautious"),
        cond("ROE [F11] rises above debt [F15]", "Favourable"),
      ]).weak_conditions,
    ).toEqual([]),
  );

  it.each([
    "ROE falls below its current 18.0% [F11]",
    "Volumes fall for two more quarters", // no ID
    "ROE [F11] falls", // no second value, no trend
    "ROE [F11] keeps falling below its current value",
  ])("sends back: %s", (t) => {
    const result = check([
      cond(t, "Cautious"),
      cond("ROE [F11] rises above debt [F15]", "Favourable"),
    ]);
    expect(result.weak_conditions).toEqual([t]);
    expect(needsRegeneration(result)).toBe(true);
    expect(verificationFeedback(result)).toContain(t);
  });

  // Pack: P/E 42.3x, ROE 18.0%, debt to equity 0.35x, 1-year return -32.1%,
  // 50-day average 1,142.90, 200-day average 1,150.98.
  it.each([
    ["ROE [F11] stays above the 1-year return [F21]", "18.0% against -32.1%"],
    ["1-year return [F21] falls below ROE [F11]", "-32.1% against 18.0%"],
    ["P/E [F7] exceeds debt to equity [F15]", "42.3x against 0.35x"],
    ["1-year return [F21] turns negative", "-32.1%"],
  ])("sends back what is already true: %s", (t, now) => {
    const result = check([
      cond(t, "Cautious"),
      cond("ROE [F11] keeps rising for two more quarters", "Favourable"),
    ]);
    expect(result.met_conditions).toEqual([{ condition: t, now }]);
    expect(needsRegeneration(result)).toBe(true);
    expect(verificationFeedback(result)).toContain(`"${t}" (now ${now})`);
  });

  it.each([
    "ROE [F11] falls below the 1-year return [F21]", // not true yet
    "1-year return [F21] turns positive",
    "1-year return [F21] falls further below ROE [F11]", // a trend
    "ROE [F11] stays above the 1-year return [F21] and debt rises", // compound
    "ROE [F11] stays above debt to equity [F15]", // different units
    "ROE [F11] declines for two consecutive quarters",
  ])("doesn't call already true: %s", (t) =>
    expect(
      check([
        cond(t, "Cautious"),
        cond("ROE [F11] keeps rising for two more quarters", "Favourable"),
      ]).met_conditions,
    ).toEqual([]),
  );

  it("needs one condition each way", () => {
    const result = check([
      cond("ROE [F11] falls below debt [F15]", "Cautious"),
      cond("ROE [F11] keeps falling for two more quarters", "Cautious"),
    ]);
    expect(result.one_sided_conditions).toBe(true);
    expect(verificationFeedback(result)).toContain('"towards": "Favourable"');
  });

  it("checks numbers in why_it_stands too", () => {
    const v = verdict();
    v.decisive_factors[0]!.why_it_stands = "ROE was 25% before";
    const { output, result } = verifyVerdict(testPack, v);
    expect(result.unverified_numbers).toMatchObject([
      { text: "25%", where: "decisive_factors[0]" },
    ]);
    expect(output.decisive_factors[0]!.unverified).toBe(true);
  });
});

describe("data limitations", () => {
  it("copies the pack's missing items and notes when the Judge lists none", () => {
    const { output, result } = verifyVerdict(
      testPack,
      verdict({ data_limitations: [] }),
    );
    expect(output.data_limitations).toEqual([
      ...testPack.missing.map((m) => `Missing: ${m}`),
      ...testPack.notes,
    ]);
    expect(output.data_limitations.length).toBeGreaterThan(0);
    expect(result.limitations_filled).toBe(true);
    expect(needsRegeneration(result)).toBe(false);
  });

  it("keeps the Judge's own list", () => {
    const { output, result } = verifyVerdict(testPack, verdict());
    expect(output.data_limitations).toEqual(["EV/EBITDA is missing"]);
    expect(result.limitations_filled).toBeUndefined();
  });

  it("always says when there was little data, once, whatever the Judge wrote", () => {
    const limited = "Limited data for this stock: 5 of 25 figures were found.";
    const pack = { ...testPack, limited };
    const said = (list: string[]) =>
      verifyVerdict(pack, verdict({ data_limitations: list })).output
        .data_limitations;
    expect(said(["EV/EBITDA is missing"])).toEqual([
      limited,
      "EV/EBITDA is missing",
    ]);
    expect(said([limited])).toEqual([limited]);
    expect(said([])).toEqual([
      limited,
      ...testPack.missing.map((m) => `Missing: ${m}`),
      ...testPack.notes,
    ]);
  });

  it("leaves an empty list when the pack has nothing to report", () => {
    const pack = { ...testPack, missing: [], notes: [] };
    const { output } = verifyVerdict(pack, verdict({ data_limitations: [] }));
    expect(output.data_limitations).toEqual([]);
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
        what_would_change_view: [
          {
            condition: "P/E [F7] below 30x and ROE [F11]",
            towards: "Favourable",
          },
          {
            condition: "ROE [F11] falls below debt [F15]",
            towards: "Cautious",
          },
        ],
      }),
    );
    expect(v.result.banned_terms).toEqual(["Sell"]);
    expect(v.result.unverified_numbers[0]!.where).toBe(
      "what_would_change_view[0]",
    );
  });
});
