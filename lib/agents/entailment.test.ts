import { describe, expect, it, vi } from "vitest";
import { testPack } from "./__fixtures__";
import { checkNewsClaims, paraphrasesNote } from "./entailment";
import type { CallLLM, LLMCall } from "./llm";

const claim = (text: string, evidence: string[], i = 0) => ({
  where: `arguments[${i}]`,
  text,
  evidence,
});

/** Checker that returns fixed results through the real schema. */
const answering = (results: unknown[]) => {
  const seen: string[] = [];
  const llm = (async (call: LLMCall<unknown>) => {
    seen.push(call.user);
    return { data: call.schema.parse({ results }) };
  }) as unknown as CallLLM;
  return { llm, seen };
};

describe("checkNewsClaims", () => {
  it("batches only the claims that rest on news, with their headlines", async () => {
    const { llm, seen } = answering([
      { claim: 0, verdict: "supported", reason: "" },
      { claim: 1, verdict: "not_supported", reason: "misread" },
    ]);
    const { checks } = await checkNewsClaims(
      testPack,
      [
        claim("ROE is 18.0%", ["F11"], 0),
        claim("Volumes rose 12%", ["N2", "F11"], 1),
        claim("The fire (N1) shut the plant", ["F11"], 2),
      ],
      llm,
    );
    expect(seen).toHaveLength(1);
    expect(seen[0]).not.toContain("ROE is 18.0%");
    expect(seen[0]).toMatch(
      /CLAIM 1: The fire \(N1\) shut the plant\n  \[F11\].*\n  \[N1\]/,
    );
    expect(checks).toEqual([
      {
        where: "arguments[1]",
        claim: "Volumes rose 12%",
        news: ["N2"],
        verdict: "supported",
        reason: "",
      },
      {
        where: "arguments[2]",
        claim: "The fire (N1) shut the plant",
        news: ["N1"],
        verdict: "not_supported",
        reason: "misread",
      },
    ]);
  });

  it("makes no call when nothing cites news", async () => {
    const llm = vi.fn() as unknown as CallLLM;
    const r = await checkNewsClaims(testPack, [claim("ROE", ["F11"])], llm);
    expect(r).toEqual({ checks: [], call: null });
    expect(llm).not.toHaveBeenCalled();
  });

  it("counts 'partly' only when the model names the invented fact", async () => {
    const verdictFor = async (added_fact: string | null) => {
      const { llm } = answering([
        { claim: 0, added_fact, verdict: "partly", reason: "" },
      ]);
      return (await checkNewsClaims(testPack, [claim("x", ["N1"])], llm))
        .checks[0]!.verdict;
    };
    expect(await verdictFor("the plant closed")).toBe("partly");
    expect(await verdictFor(null)).toBe("supported");
  });

  it("fails a claim that gives the headline's number to something else", async () => {
    const { llm } = answering([
      {
        claim: 0,
        wrong_subject: true,
        added_fact: "unit grew",
        verdict: "partly",
        reason: "",
      },
    ]);
    const { checks } = await checkNewsClaims(
      testPack,
      [claim("x", ["N1"])],
      llm,
    );
    expect(checks[0]!.verdict).toBe("not_supported");
  });

  it("rejects an answer that skips a claim, leaving the claims unchecked", async () => {
    const { llm } = answering([]);
    const { checks } = await checkNewsClaims(
      testPack,
      [claim("x", ["N1"])],
      llm,
    );
    expect(checks[0]!.verdict).toBe("unchecked");
  });

  it("tells the checker when a headline is only about share listing", async () => {
    const headline = "NSE F&O Changes: TEST Exits Derivatives Segment";
    const pack = { ...testPack, news: [{ ...testPack.news[0]!, headline }] };
    const { llm, seen } = answering([
      { claim: 0, verdict: "supported", reason: "" },
    ]);
    await checkNewsClaims(pack, [claim("x", ["N1"])], llm);
    expect(seen[0]).toContain("changed which SHARES it lists");
  });

  it("checks claims that restate a pack note, even without news", async () => {
    const note =
      "Filing notes (Q2 FY27): NPA ratios are on customer assets; on advances alone, gross NPA is 1.23%. NIM basis not stated in the release.";
    const pack = { ...testPack, notes: [note] };
    const { llm, seen } = answering([
      { claim: 0, verdict: "not_supported", reason: "changes the basis" },
    ]);
    const { checks } = await checkNewsClaims(
      pack,
      [
        claim(
          "NPA ratios are on customer assets based strictly on advances only, so asset quality looks better than it is.",
          ["F27"],
        ),
        claim("ROE is 18.0%", ["F11"], 1),
      ],
      llm,
    );
    expect(seen[0]).toContain("CLAIM 0 (restates the NOTES): NPA ratios");
    expect(seen[0]).not.toContain("ROE is 18.0%");
    expect(checks).toMatchObject([
      { where: "arguments[0]", news: [], verdict: "not_supported" },
    ]);
  });
});

describe("note citations", () => {
  it("checks a claim that cites a NOTE ID against the notes", async () => {
    const { llm, seen } = answering([
      { claim: 0, verdict: "supported", reason: "ok" },
    ]);
    await checkNewsClaims(
      testPack,
      [claim("Growth is volatile.", ["NOTE1"])],
      llm,
    );
    expect(seen[0]).toContain(
      "CLAIM 0 (restates the NOTES): Growth is volatile.",
    );
    expect(seen[0]).toContain("[NOTE1] Quarterly revenue growth");
  });
});

describe("paraphrasesNote", () => {
  const notes = [
    "Filing notes (Q2 FY27): NPA ratios are on customer assets; on advances alone, gross NPA is 1.23%. CASA is the quarterly average.",
  ];
  it.each([
    "NPA ratios are on customer assets based strictly on advances only",
    "Gross NPA on advances alone is 1.23%, higher than the customer-asset ratio",
  ])("matches: %s", (t) => expect(paraphrasesNote(t, notes)).toBe(true));
  it.each(["ROE of 16.5% beats the cost of equity", "Net NPA is low at 0.30%"])(
    "ignores: %s",
    (t) => expect(paraphrasesNote(t, notes)).toBe(false),
  );
});
