import { describe, expect, it } from "vitest";
import {
  isFinancialIndustry,
  istDate,
  mapAnnualStatements,
  mapChartQuotes,
  mapFundamentals,
  mapQuote,
  mapSearch,
  suspectZero,
} from "./yahoo";

// Trimmed real responses for IEX.NS (2026-12-14).
const quote = {
  longName: "Indian Energy Exchange Limited",
  currency: "INR",
  regularMarketPrice: 109.02,
  regularMarketPreviousClose: 110.6,
  fiftyTwoWeekHigh: 160.27,
  fiftyTwoWeekLow: 99.5,
  marketCap: 96898154496,
  regularMarketTime: new Date("2026-12-14T07:58:23.000Z"),
};

const summary = {
  price: { longName: "Indian Energy Exchange Limited" },
  assetProfile: {
    sectorDisp: "Financial Services",
    industryDisp: "Capital Markets",
  },
  summaryDetail: { trailingPE: 18.57, dividendYield: 0.0362 },
  defaultKeyStatistics: { priceToBook: 6.66, enterpriseToEbitda: 11.915 },
  financialData: {
    returnOnEquity: 0.38613,
    operatingMargins: 0.83988,
    profitMargins: 0.66585,
    debtToEquity: 0.599, // Yahoo: percent
    currentRatio: 1.938,
    revenueGrowth: 0.107,
    earningsGrowth: 0.122,
  },
};

describe("mapQuote", () => {
  it("maps fields and computes the day change as a decimal", () => {
    const q = mapQuote(quote);
    expect(q.price).toBe(109.02);
    expect(q.dayChangePct).toBeCloseTo(109.02 / 110.6 - 1, 12);
    expect(q.marketCap).toBe(96898154496);
    expect(q.marketTime).toBe("2026-12-14T07:58:23.000Z");
  });

  it("keeps missing fields null, never 0", () => {
    const q = mapQuote({ regularMarketPrice: 10 });
    expect(q.prevClose).toBeNull();
    expect(q.dayChangePct).toBeNull();
    expect(q.marketCap).toBeNull();
    expect(mapQuote({ regularMarketPrice: Number.NaN }).price).toBeNull();
  });
});

describe("mapFundamentals", () => {
  it("normalises units to decimals/ratios", () => {
    const f = mapFundamentals(summary);
    expect(f.sector).toBe("Financial Services");
    expect(f.dividendYield).toBe(0.0362);
    expect(f.debtToEquity).toBeCloseTo(0.00599, 12);
    expect(f.roe).toBe(0.38613);
    expect(f.roce).toBeNull();
  });

  it("handles a bank-like response with no balance-sheet ratios", () => {
    const f = mapFundamentals({ financialData: { returnOnEquity: 0.15 } });
    expect(f.debtToEquity).toBeNull();
    expect(f.currentRatio).toBeNull();
    expect(f.evEbitda).toBeNull();
    expect(f.name).toBeNull();
  });
});

describe("mapChartQuotes", () => {
  it("drops null closes, sorts, converts to IST dates and de-dupes days", () => {
    const bars = mapChartQuotes([
      {
        date: new Date("2026-12-14T03:45:00Z"),
        close: 109,
        open: 110,
        high: 112,
        low: 108,
        volume: 5,
      },
      {
        date: new Date("2026-12-11T03:45:00Z"),
        close: 110.6,
        open: null,
        high: null,
        low: null,
        volume: null,
      },
      { date: new Date("2026-12-12T03:45:00Z"), close: null },
      { date: new Date("2026-12-14T09:59:00Z"), close: 109.5 },
    ]);
    expect(bars.map((b) => [b.date, b.close])).toEqual([
      ["2026-12-11", 110.6],
      ["2026-12-14", 109.5],
    ]);
  });

  it("istDate rolls over at IST midnight", () => {
    expect(istDate(new Date("2026-12-13T18:29:00Z"))).toBe("2026-12-13");
    expect(istDate(new Date("2026-12-13T18:31:00Z"))).toBe("2026-12-14");
  });
});

describe("zeros audit rules", () => {
  it("nulls INFY's placeholder 0 earnings growth when earningsQuarterlyGrowth disagrees", () => {
    const f = mapFundamentals({
      financialData: { earningsGrowth: 0 },
      defaultKeyStatistics: { earningsQuarterlyGrowth: -0.026 },
    });
    expect(f.earningsGrowthYoy).toBeNull();
    expect(f.qualityFlags).toEqual([
      { field: "earnings_growth_yoy", value: 0, reason: "suspect_zero" },
    ]);
  });

  it("keeps a real zero (DMART pays no dividend) and an uncontradicted zero", () => {
    expect(
      mapFundamentals({ summaryDetail: { dividendYield: 0 } }).dividendYield,
    ).toBe(0);
    expect(suspectZero("x", 0, null)).toEqual({ value: 0, flags: [] });
    expect(suspectZero("x", 0, 0)).toEqual({ value: 0, flags: [] });
  });
});

describe("isFinancialIndustry", () => {
  it.each([
    ["Banks - Regional", "Financial Services", true],
    ["Banks—Diversified", "Financial Services", true],
    ["Credit Services", "Financial Services", true],
    ["Insurance - Life", "Financial Services", true],
    ["Capital Markets", "Financial Services", false], // IEX: an exchange, normal P&L
    ["Information Technology Services", "Technology", false],
    [null, "Technology", false],
    [null, "Financial Services", null],
    [null, null, null],
  ] as const)("%s / %s → %s", (industry, sector, expected) => {
    expect(isFinancialIndustry(industry, sector)).toBe(expected);
  });
});

describe("mapAnnualStatements", () => {
  it("maps Yahoo rows and derives EBIT from pre-tax income + interest when missing", () => {
    const rows = mapAnnualStatements([
      {
        date: new Date("2026-03-31T00:00:00Z"),
        operatingRevenue: 100,
        netIncome: 10,
        EBIT: 15,
        totalAssets: 200,
        currentLiabilities: 50,
      },
      {
        date: new Date("2025-03-31T00:00:00Z"),
        totalRevenue: 90,
        netIncomeCommonStockholders: 9,
        pretaxIncome: 12,
        interestExpense: 2,
      },
      { date: "not a date" },
    ]);
    expect(rows).toEqual([
      {
        periodEnd: "2026-03-31",
        revenue: 100,
        netIncome: 10,
        ebit: 15,
        totalAssets: 200,
        currentLiabilities: 50,
      },
      {
        periodEnd: "2025-03-31",
        revenue: 90,
        netIncome: 9,
        ebit: 14,
        totalAssets: null,
        currentLiabilities: null,
      },
    ]);
  });
});

describe("mapSearch", () => {
  const share = (symbol: string, longname: string, more = {}) => ({
    symbol,
    longname,
    quoteType: "EQUITY",
    ...more,
  });
  it("keeps only shares listed on the NSE, with readable names", () => {
    const quotes = [
      share("BAJFINANCE.NS", "Bajaj Finance Limited"),
      share("BAJFINANCE.BO", "Bajaj Finance Limited"),
      share("M&M.NS", "Mahindra &amp; Mahindra Limited"),
      share("NIFTYBEES.NS", "Nippon India ETF", { quoteType: "ETF" }),
      share("BF", "Brown-Forman"),
      { symbol: "NONAME.NS", quoteType: "EQUITY" },
      { symbol: "SHORT.NS", quoteType: "EQUITY", shortname: "SHORT LTD" },
      { name: "A private company", index: "companies" },
      null,
    ];
    expect(mapSearch({ quotes })).toEqual([
      { ticker: "BAJFINANCE.NS", name: "Bajaj Finance Limited" },
      { ticker: "M&M.NS", name: "Mahindra & Mahindra Limited" },
      { ticker: "SHORT.NS", name: "SHORT LTD" },
    ]);
  });
  it("finds nothing in an answer of another shape", () => {
    expect(mapSearch({})).toEqual([]);
    expect(mapSearch({ quotes: "none" })).toEqual([]);
  });
});
