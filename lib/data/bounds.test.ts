import { describe, expect, it } from "vitest";
import { applyBounds, isPlausible } from "./bounds";

describe("bounds", () => {
  it("rejects INFY's EV/EBITDA of 995", () => {
    expect(isPlausible("ev_ebitda", 995)).toBe(false);
    const r = applyBounds({ ev_ebitda: 995, pe: 15.9, price: 1191 });
    expect(r.values).toEqual({ ev_ebitda: null, pe: 15.9, price: 1191 });
    expect(r.flags).toEqual([
      { field: "ev_ebitda", value: 995, reason: "out_of_range" },
    ]);
  });

  it("accepts boundary values and leaves nulls and unbounded fields alone", () => {
    expect(isPlausible("pe", 0)).toBe(true);
    expect(isPlausible("pe", 500)).toBe(true);
    expect(isPlausible("dividend_yield", 0.25)).toBe(true);
    const r = applyBounds({ pe: null, return_1y: -0.99 });
    expect(r.flags).toEqual([]);
    expect(r.values.return_1y).toBe(-0.99);
  });

  it.each([
    ["pe", -3],
    ["pb", 101],
    ["dividend_yield", 0.3],
    ["roe", 1.6],
    ["roce", -1.2],
    ["operating_margin", 1.2],
    ["net_margin", -1.5],
    ["debt_to_equity", 25],
    ["current_ratio", 21],
    ["revenue_growth_yoy", -0.95],
    ["earnings_growth_yoy", 11],
    ["revenue_growth_annual", 3.5],
    ["earnings_growth_annual", -6],
  ] as const)("rejects %s = %s", (field, value) => {
    expect(isPlausible(field, value)).toBe(false);
  });

  it("keeps a plausible negative growth", () => {
    expect(isPlausible("earnings_growth_yoy", -0.88)).toBe(true); // JYOTHYLAB: suspicious but possible
  });
});
