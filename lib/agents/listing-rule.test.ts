import { describe, expect, it } from "vitest";
import { testPack } from "./__fixtures__";
import { checkNewsClaims } from "./entailment";
import type { CallLLM, LLMCall } from "./llm";
import { treatsListingAsBusiness } from "./listing-rule";

describe("treatsListingAsBusiness", () => {
  // Misreadings from earlier evals of IEX.
  it.each([
    "Exit from the NSE derivatives segment removes a stable fee source, potentially lowering future operating leverage and pressuring margins.",
    "Exit from derivatives segment reduces diversification and could signal weakness in that business line.",
    "Recent strategic moves – incorporation of a mineral exchange subsidiary and exit from the derivatives segment – add execution uncertainty.",
    "IEX trades at premium multiples, faces earnings pressure from lost derivatives business and unproven mineral-exchange diversification.",
    "Despite high profitability, IEX faces structural derivatives exit pressures.",
    "The exchange has exited the F&O derivatives segment, which reduces derivatives market participation.",
    "Recent strategic moves—exploring a mineral-exchange subsidiary and exiting the derivatives segment—introduce execution risk and may divert focus from its core energy-trading platform.",
    "Removal from the Nifty index cuts a revenue source for the company.",
    "Exit from the NSE derivatives segment (N10) removes a stable fee source, potentially lowering future operating leverage and pressuring margins that are currently high but may not be sustainable.",
  ])("catches: %s", (t) => expect(treatsListingAsBusiness(t)).toBe(true));

  // Fair descriptions of the same headline.
  it.each([
    "The stock was removed from the NSE F&O derivatives segment effective November 25, which may reduce trading liquidity and institutional participation in the shares.",
    "The exit from the F&O segment concerns share trading mechanics, not core business operations.",
    "While the share price has declined and the stock exited the F&O segment, these factors are external to the company's core operational performance.",
    "The removal from the NSE F&O derivatives segment is a regulatory exchange-level change.",
    "Strong execution keeps margins at 84.0%.", // no listing words
    "Leaving the F&O list is a share-trading change, not a strategic move.",
  ])("accepts: %s", (t) => expect(treatsListingAsBusiness(t)).toBe(false));
});

describe("news check with the listing rule", () => {
  const listing = "NSE F&O Changes: TEST Exits Derivatives Segment";
  const pack = {
    ...testPack,
    news: [{ ...testPack.news[0]!, headline: listing }],
  };
  const supportsAll = (async (call: LLMCall<unknown>) => ({
    data: call.schema.parse({
      results: [{ claim: 0, verdict: "supported", reason: "fine" }],
    }),
  })) as unknown as CallLLM;
  const claim = (text: string) => [
    { where: "arguments[0]", text, evidence: ["N1"] },
  ];

  it("fails the claim even when the model supports it", async () => {
    const { checks } = await checkNewsClaims(
      pack,
      claim("Leaving derivatives cuts a fee source."),
      supportsAll,
    );
    expect(checks[0]).toMatchObject({
      verdict: "not_supported",
      reason: expect.stringContaining("code rule"),
    });
  });

  it("leaves a fair description to the model", async () => {
    const { checks } = await checkNewsClaims(
      pack,
      claim("The stock left the F&O list, which may cut trading liquidity."),
      supportsAll,
    );
    expect(checks[0]!.verdict).toBe("supported");
  });

  it("ignores business words when the headline is not about listing", async () => {
    const { checks } = await checkNewsClaims(
      testPack,
      claim("The derivatives business adds fee income."),
      supportsAll,
    );
    expect(checks[0]!.verdict).toBe("supported");
  });

  it("still fails it when no model could be reached", async () => {
    const down = (() => Promise.reject(new Error("down"))) as CallLLM;
    const { checks } = await checkNewsClaims(
      pack,
      claim("Leaving derivatives cuts a fee source."),
      down,
    );
    expect(checks[0]!.verdict).toBe("not_supported");
  });
});
