import { describe, expect, it } from "vitest";
import {
  opening,
  rebuttal,
  testPack,
  verdict,
} from "@/lib/agents/__fixtures__";
import { holdStance, publishVotes } from "@/lib/agents/reasoning";
import type { Stance } from "@/lib/agents/schemas";
import type { StepVerification } from "@/lib/agents/tribunal";
import { verifyVerdict } from "@/lib/agents/verify";
import { checkSteps } from "./checks";
import {
  describeVotes,
  toPackView,
  toReportView,
  type StoredReport,
} from "./report";

const vote = (stance: Stance, bull: number, bear: number) => ({
  verdict: verdict({ stance, scores: { bull, bear } }),
  problems: 0,
  warnings: false,
});
const tally = (...votes: ReturnType<typeof vote>[]) =>
  describeVotes(publishVotes(votes).verdict);

describe("votes in words", () => {
  it("counts them, most first, and says why a verdict is borderline", () => {
    expect(
      tally(
        vote("Cautious", 2, 5),
        vote("Cautious", 2, 5),
        vote("Cautious", 2, 5),
      ),
    ).toMatchObject({ tally: "3–0", words: "3 Cautious" });
    const split = tally(
      vote("Neutral", 3, 3),
      vote("Cautious", 2, 6),
      vote("Cautious", 2, 5),
    )!;
    expect(split).toMatchObject({
      tally: "2–1",
      words: "2 Cautious, 1 Neutral",
      borderline: "split",
    });
    expect(split.ballots.map((b) => b.shown)).toEqual([false, true, false]);
    expect(
      tally(
        vote("Favourable", 6, 1),
        vote("Neutral", 3, 3),
        vote("Cautious", 1, 5),
      ),
    ).toMatchObject({ tally: "1–1–1", borderline: "no_majority" });
  });

  it("is null for reports from before voting", () =>
    expect(describeVotes(verdict())).toBeNull());
});

describe("report view", () => {
  const stored: StoredReport = {
    ticker: "TEST.NS",
    as_of: null,
    data_pack: {
      ...testPack,
      news: [
        testPack.news[0]!,
        { ...testPack.news[1]!, url: "javascript:alert(1)" },
      ],
    },
    bull: { opening: opening(), rebuttal: rebuttal() },
    bear: { opening: opening(), rebuttal: rebuttal() },
    judge: verdict(),
    verification: {},
    usage: [],
    model_info: { prompt_version: "v9.2", models: [] },
    duration_ms: null,
  };
  const view = toReportView(stored);

  it("can look up every kind of citation", () => {
    expect(view.evidence.F7).toMatchObject({ kind: "fact", value: "42.3x" });
    expect(view.evidence.N1).toMatchObject({ kind: "news", source: "Mint" });
    expect(view.evidence.NOTE1).toMatchObject({ kind: "note" });
    expect(view.symbol).toBe("TEST");
  });

  it("works past prices out from the stored returns", () => {
    const pack = structuredClone(testPack);
    const set = (id: string, value: number) => {
      const f = pack.facts.find((x) => x.id === id);
      if (f) f.value = value;
      else pack.facts.push({ ...pack.facts[0]!, id, value });
    };
    set("F1", 80);
    set("F21", -0.2);
    const { price } = toPackView(pack);
    expect(price!.trail[0]).toMatchObject({ label: "1 year ago", at: 0 });
    expect(price!.trail[0]!.value).toBeCloseTo(100);
    expect(price!.trail.at(-1)).toMatchObject({ at: 1, value: 80 });
    expect(price!.closes).toEqual([]);
  });

  it("ends the daily closes with the price on the page", () => {
    const { price } = toPackView(testPack, [
      { date: "2020-01-01", close: 90 },
      { date: testPack.asOf, close: 1 }, // the page's own price wins
    ]);
    expect(price!.closes).toEqual([
      { date: "2020-01-01", close: 90 },
      { date: testPack.asOf, close: price!.now },
    ]);
  });

  it("dates a report by its last trading day, not by the day of the fetch", () => {
    const closes = [
      { date: "2020-01-01", close: 90 },
      { date: "2020-01-02", close: 91 },
      { date: "2099-01-01", close: 92 }, // traded after the report was made
    ];
    const v = toReportView({ ...stored, as_of: testPack.asOf }, closes);
    expect(v.asOf).toBe("2020-01-02");
    expect(v.price!.date).toBe("2020-01-02");
    expect(v.price!.closes).toHaveLength(2);
    expect(v.evidence.F1!.asOf).toBe("2020-01-02");
    expect(v.evidence.NOTE1!.asOf).toBe("2020-01-02");
    // A headline keeps its own date, and so does a pack without closes.
    expect(v.evidence.N1!.asOf).toBe(testPack.news[0]!.date);
    expect(toPackView(testPack).asOf).toBe(testPack.asOf);
  });

  it("puts the heaviest argument first and price-only ones last", () => {
    const [a, b] = verdict().decisive_factors;
    const { decisive_factors } = toReportView({
      ...stored,
      judge: verdict({
        decisive_factors: [
          { ...a!, factor: "price only", evidence: ["F3"], weight: 3 },
          { ...b!, factor: "light", evidence: ["F7"], weight: 1 },
          { ...b!, factor: "heavy", evidence: ["F7"], weight: 2 },
        ],
      }),
    }).verdict;
    expect(decisive_factors.map((f) => [f.factor, f.weight])).toEqual([
      ["heavy", 2],
      ["light", 1],
      ["price only", 0],
    ]);
  });

  it("doesn't call a kept stance borderline when the new votes were split", () => {
    const { verdict: v } = publishVotes([
      vote("Favourable", 8, 4),
      vote("Favourable", 8, 4),
      vote("Neutral", 5, 5),
    ]);
    const kept = holdStance(
      { stance: "Neutral", since: "2026-12-18T10:00:00Z" },
      v,
    );
    const shown = toReportView({ ...stored, judge: kept }).verdict;
    expect(shown).toMatchObject({
      stance: "Neutral",
      kept_stance: { lean: "Favourable" },
      votes: { tally: "2–1" },
    });
    expect(shown.borderline).toBeUndefined();
    expect(shown.votes!.borderline).toBeUndefined();
  });

  it("withholds headlines with a trading call, but keeps their row", () => {
    const pack = structuredClone(testPack);
    const news = (headline: string) => ({ ...pack.news[0]!, headline });
    pack.news = [
      news("TCS is Rated Buy"),
      news("Broker cuts price target on TCS"),
      news("TCS announces share buyback"),
      news("TCS falls as sell-off deepens"),
    ];
    expect(toPackView(pack).news.map((n) => n.label)).toEqual([
      "Headline withheld: it uses advice wording",
      "Headline withheld: it uses advice wording",
      "TCS announces share buyback",
      "TCS falls as sell-off deepens",
    ]);
  });

  it("knows who cites what", () => {
    for (const [id, voices] of Object.entries(view.citedBy)) {
      expect(id).toMatch(/^(?:F|N|NOTE)\d+$/);
      expect(new Set(voices).size).toBe(voices.length);
    }
    expect(Object.values(view.citedBy).flat()).toContain("judge");
  });

  it("keeps every fact, in groups", () => {
    const grouped = view.factGroups.flatMap((g) => g.items);
    expect(grouped).toHaveLength(testPack.facts.length);
    expect(view.factGroups.map((g) => g.group)).toContain("Valuation");
  });

  it("marks conditions that still fail a check", () => {
    const [first, second] = verdict().what_would_change_view;
    const { result } = verifyVerdict(testPack, verdict());
    const marked = toReportView({
      ...stored,
      verification: {
        "judge.verdict": {
          ...result,
          warnings: true,
          weak_conditions: [first!.condition],
        },
      },
    }).verdict.what_would_change_view;
    expect(marked[0]!.flag).toBe("Compares nothing in the data");
    expect(marked[1]).toEqual(second);
  });

  it("links only to web addresses", () => {
    expect(view.news[0]!.url).toBe("https://example.com/1");
    expect(view.news[1]!.url).toBeUndefined();
  });
});

describe("checks in words", () => {
  const checked = (condition: string) =>
    verifyVerdict(
      testPack,
      verdict({
        what_would_change_view: [
          ...verdict().what_would_change_view,
          { condition, towards: "Cautious" },
        ],
      }),
    ).result;

  it("tells fixed, flagged and removed apart", () => {
    const first = checked("ROE [F11] falls below 12%");
    const final = verifyVerdict(testPack, verdict()).result;
    const step = (over: Partial<StepVerification>) =>
      checkSteps({
        "judge.verdict": {
          ...final,
          warnings: false,
          first_attempt: first,
          ...over,
        },
      })[0]!.notes.map((n) => n.outcome);

    expect(new Set(step({}))).toEqual(new Set(["fixed"]));
    expect(step({ dropped_conditions: ["ROE [F11] falls below 12%"] })).toEqual(
      expect.arrayContaining(["removed"]),
    );
    expect(new Set(step({ ...first }))).toEqual(new Set(["flagged"]));
  });
});
