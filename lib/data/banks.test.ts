import { describe, expect, it } from "vitest";
import {
  BankMetricsValidationError,
  isBankMetricsStale,
  parseBankMetrics,
} from "./banks";

const empty = {
  ticker: "HDFCBANK.NS",
  period: "",
  period_end: "",
  gross_npa_pct: null,
  net_npa_pct: null,
  nim_pct: null,
  casa_ratio_pct: null,
  capital_adequacy_pct: null,
  advances_growth_yoy_pct: null,
  deposits_growth_yoy_pct: null,
  source_url: "",
  notes: "",
};
const valid = {
  ...empty,
  period: "Q2 FY27",
  period_end: "2026-09-30",
  gross_npa_pct: 1.33,
  nim_pct: 3.4,
  deposits_growth_yoy_pct: -1.5,
  source_url: "https://www.hdfcbank.com/investor-relations/q2fy27-results.pdf",
};

const problems = (json: unknown) => {
  try {
    parseBankMetrics(json);
    return [];
  } catch (e) {
    expect(e).toBeInstanceOf(BankMetricsValidationError);
    return (e as BankMetricsValidationError).problems;
  }
};

describe("parseBankMetrics", () => {
  it("accepts the all-null template as placeholders", () => {
    const r = parseBankMetrics([empty, { ...empty, ticker: "ICICIBANK" }]);
    expect(r.entries).toEqual([]);
    expect(r.placeholders.map((p) => p.ticker)).toEqual([
      "HDFCBANK.NS",
      "ICICIBANK.NS",
    ]);
  });

  it("accepts a valid entry", () => {
    const r = parseBankMetrics([valid]);
    expect(r.entries).toHaveLength(1);
    expect(r.entries[0]?.gross_npa_pct).toBe(1.33);
  });

  it("defaults an omitted basis to unstated and rejects unknown ones", () => {
    expect(parseBankMetrics([valid]).entries[0]).toMatchObject({
      nim_basis: "unstated",
      casa_basis: "unstated",
    });
    expect(problems([{ ...valid, nim_basis: "assets" }])[0]).toMatch(
      /nim_basis/,
    );
    expect(problems([{ ...valid, casa_basis: "avg" }])[0]).toMatch(
      /casa_basis/,
    );
  });

  it("rejects a metric without a source URL", () => {
    expect(problems([{ ...valid, source_url: "" }])).toEqual([
      "HDFCBANK.NS (entry 0) source_url: every non-null metric needs a source_url (http/https link to the filing)",
    ]);
    expect(problems([{ ...valid, source_url: "see filing" }])).toHaveLength(1);
  });

  it("rejects out-of-range percentages and bad dates", () => {
    expect(problems([{ ...valid, gross_npa_pct: 133 }])[0]).toMatch(
      /gross_npa_pct: must be within 0-100/,
    );
    expect(problems([{ ...valid, nim_pct: -1 }])[0]).toMatch(/nim_pct/);
    expect(problems([{ ...valid, period_end: "2026-13-45" }])[0]).toMatch(
      /period_end/,
    );
    expect(problems([{ ...valid, period: " " }])[0]).toMatch(
      /period is required/,
    );
  });

  it("rejects unknown fields, bad tickers and duplicate periods", () => {
    expect(problems([{ ...valid, npa: 1 }])).toHaveLength(1);
    expect(problems([{ ...valid, ticker: "HDFC BANK" }])[0]).toMatch(
      /invalid ticker/,
    );
    expect(problems([valid, valid])).toEqual([
      "duplicate entry for HDFCBANK.NS Q2 FY27",
    ]);
  });
});

describe("isBankMetricsStale", () => {
  it("is stale more than 6 months after the period end", () => {
    expect(isBankMetricsStale("2026-09-30", "2026-12-14")).toBe(false);
    expect(isBankMetricsStale("2026-06-30", "2026-12-30")).toBe(false); // exactly 6 months
    expect(isBankMetricsStale("2026-06-30", "2026-12-31")).toBe(true);
  });
});
