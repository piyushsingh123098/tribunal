import { describe, expect, it } from "vitest";
import { InvalidTickerError } from "./errors";
import { asCompanyQuery, normalizeTicker, symbolOf } from "./ticker";

describe("normalizeTicker", () => {
  it.each([
    ["IEX", "IEX.NS"],
    ["iex", "IEX.NS"],
    ["IEX.NS", "IEX.NS"],
    ["iex.ns", "IEX.NS"],
    ["NSE:IEX", "IEX.NS"],
    ["nse:iex", "IEX.NS"],
    ["  IEX  ", "IEX.NS"],
    ["M&M", "M&M.NS"],
    ["BAJAJ-AUTO", "BAJAJ-AUTO.NS"],
    ["NSE:BAJAJ-AUTO.NS", "BAJAJ-AUTO.NS"],
  ])("%s → %s", (input, expected) => {
    expect(normalizeTicker(input)).toBe(expected);
  });

  it.each([
    "",
    "   ",
    "NSE:",
    ".NS",
    "IEX.BO",
    "IEX NS",
    "IE$X",
    "-IEX",
    "A".repeat(21),
    "BSE:IEX",
  ])("rejects %j", (input) => {
    expect(() => normalizeTicker(input)).toThrow(InvalidTickerError);
  });

  it("symbolOf strips the suffix", () => {
    expect(symbolOf("IEX.NS")).toBe("IEX");
    expect(symbolOf("nse:tcs")).toBe("TCS");
  });
});

describe("asCompanyQuery", () => {
  it("asks the same question in the same words", () => {
    expect(asCompanyQuery("  Bajaj   Finance ")).toBe("bajaj finance");
    expect(asCompanyQuery("M&M")).toBe("m&m");
    expect(asCompanyQuery("Dr. Reddy's")).toBe("dr. reddy's");
  });
  it.each(["", "a", "@@@", "<script>", "x".repeat(41), "a/b"])(
    "refuses %j",
    (text) => expect(asCompanyQuery(text)).toBeNull(),
  );
});
