import YahooFinance from "yahoo-finance2";
import { TickerNotFoundError } from "./errors";
import type { Bar } from "./metrics";
import { withRetry } from "./retry";
import { normalizeTicker } from "./ticker";

/**
 * Yahoo Finance via yahoo-finance2 v4 (class API: `new YahooFinance()`).
 *
 * UNITS: every percentage is stored as a decimal (0.18 = 18%). Yahoo is not
 * consistent about this, so each field below states what Yahoo returns:
 *  - summaryDetail.dividendYield, financialData.*Margins / returnOnEquity /
 *    revenueGrowth / earningsGrowth → already decimals.
 *  - financialData.debtToEquity → a PERCENTAGE (59.9 = 0.599x) → divided by 100.
 *  - Day change is computed in code from price / previous close.
 * Money is in INR (the listing currency for .NS tickers).
 */

type Obj = Record<string, unknown>;

let client: InstanceType<typeof YahooFinance> | undefined;
function yf() {
  client ??= new YahooFinance({ suppressNotices: ["yahooSurvey"] });
  return client;
}

/** A finite number, or null. Never coerces missing data to 0. */
export function num(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}
function str(v: unknown): string | null {
  return typeof v === "string" && v.trim() ? v.trim() : null;
}
function obj(v: unknown): Obj {
  return v && typeof v === "object" ? (v as Obj) : {};
}
const div100 = (v: number | null) => (v === null ? null : v / 100);

// ---------------------------------------------------------------- types

export type QuoteData = {
  name: string | null;
  currency: string | null;
  price: number | null;
  prevClose: number | null;
  dayChangePct: number | null; // decimal, computed
  week52High: number | null;
  week52Low: number | null;
  marketCap: number | null; // INR
  marketTime: string | null; // ISO
};

export type FundamentalsData = {
  name: string | null;
  sector: string | null;
  industry: string | null;
  pe: number | null;
  pb: number | null;
  evEbitda: number | null;
  dividendYield: number | null; // decimal
  roe: number | null; // decimal
  roce: number | null; // Yahoo has no ROCE → always null for now
  operatingMargin: number | null; // decimal
  netMargin: number | null; // decimal
  debtToEquity: number | null; // ratio
  currentRatio: number | null;
  revenueGrowthYoy: number | null; // decimal, latest quarter vs year-ago quarter
  earningsGrowthYoy: number | null; // decimal, latest quarter vs year-ago quarter
};

export type MarketData = {
  ticker: string;
  quote: QuoteData | null;
  fundamentals: FundamentalsData | null;
  history: Bar[] | null;
  raw: { quote?: unknown; summary?: unknown };
};

// ---------------------------------------------------------------- pure mappers

export function mapQuote(q: Obj): QuoteData {
  const price = num(q.regularMarketPrice);
  const prevClose = num(q.regularMarketPreviousClose);
  const time = q.regularMarketTime;
  return {
    name: str(q.longName) ?? str(q.shortName),
    currency: str(q.currency),
    price,
    prevClose,
    dayChangePct: price !== null && prevClose ? price / prevClose - 1 : null,
    week52High: num(q.fiftyTwoWeekHigh),
    week52Low: num(q.fiftyTwoWeekLow),
    marketCap: num(q.marketCap),
    marketTime: time instanceof Date ? time.toISOString() : str(time),
  };
}

export function mapFundamentals(s: Obj): FundamentalsData {
  const price = obj(s.price);
  const profile = obj(s.assetProfile);
  const detail = obj(s.summaryDetail);
  const stats = obj(s.defaultKeyStatistics);
  const fin = obj(s.financialData);
  return {
    name: str(price.longName) ?? str(price.shortName),
    sector: str(profile.sectorDisp) ?? str(profile.sector),
    industry: str(profile.industryDisp) ?? str(profile.industry),
    pe: num(detail.trailingPE),
    pb: num(stats.priceToBook),
    evEbitda: num(stats.enterpriseToEbitda),
    dividendYield: num(detail.dividendYield),
    roe: num(fin.returnOnEquity),
    roce: null,
    operatingMargin: num(fin.operatingMargins),
    netMargin: num(fin.profitMargins),
    debtToEquity: div100(num(fin.debtToEquity)),
    currentRatio: num(fin.currentRatio),
    revenueGrowthYoy: num(fin.revenueGrowth),
    earningsGrowthYoy: num(fin.earningsGrowth),
  };
}

/** IST calendar date of a timestamp (NSE dates are exchange-local). */
export function istDate(d: Date): string {
  return new Date(d.getTime() + 330 * 60_000).toISOString().slice(0, 10);
}

export function mapChartQuotes(quotes: Obj[]): Bar[] {
  const bars: Bar[] = [];
  for (const q of quotes) {
    const close = num(q.close);
    if (close === null || !(q.date instanceof Date)) continue; // holidays / partial rows
    bars.push({
      date: istDate(q.date),
      open: num(q.open),
      high: num(q.high),
      low: num(q.low),
      close,
      volume: num(q.volume),
    });
  }
  bars.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  // Keep the last bar per date (Yahoo can repeat today's partial bar).
  return bars.filter((b, i) => bars[i + 1]?.date !== b.date);
}

// ---------------------------------------------------------------- fetchers

const NOT_FOUND = /not found|no data found|delisted|invalid symbol/i;

function rethrowNotFound(ticker: string) {
  return (e: unknown): never => {
    if (e instanceof Error && NOT_FOUND.test(e.message))
      throw new TickerNotFoundError(ticker, "yahoo");
    throw e;
  };
}

export async function fetchQuote(
  input: string,
): Promise<{ data: QuoteData; raw: unknown }> {
  const ticker = normalizeTicker(input);
  return withRetry(
    async (signal) => {
      const q = await yf()
        .quote(ticker, {}, { fetchOptions: { signal } })
        .catch(rethrowNotFound(ticker));
      if (!q) throw new TickerNotFoundError(ticker, "yahoo");
      return { data: mapQuote(q as Obj), raw: q };
    },
    { source: "yahoo", operation: "quote" },
  );
}

const SUMMARY_MODULES = [
  "price",
  "assetProfile",
  "summaryDetail",
  "defaultKeyStatistics",
  "financialData",
] as const;

export async function fetchFundamentals(
  input: string,
): Promise<{ data: FundamentalsData; raw: unknown }> {
  const ticker = normalizeTicker(input);
  return withRetry(
    async (signal) => {
      const s = await yf()
        .quoteSummary(
          ticker,
          { modules: [...SUMMARY_MODULES] },
          { fetchOptions: { signal } },
        )
        .catch(rethrowNotFound(ticker));
      return { data: mapFundamentals(s as Obj), raw: s };
    },
    { source: "yahoo", operation: "quoteSummary" },
  );
}

/**
 * Daily bars covering `days` calendar days (default ~13 months so a full
 * 1-year return and 200-DMA are computable). Oldest → newest.
 */
export async function fetchHistory(input: string, days = 400): Promise<Bar[]> {
  const ticker = normalizeTicker(input);
  return withRetry(
    async (signal) => {
      const res = await yf()
        .chart(
          ticker,
          { period1: new Date(Date.now() - days * 86_400_000), interval: "1d" },
          { fetchOptions: { signal } },
        )
        .catch(rethrowNotFound(ticker));
      const bars = mapChartQuotes(res.quotes as Obj[]);
      if (bars.length === 0) throw new TickerNotFoundError(ticker, "yahoo");
      return bars;
    },
    { source: "yahoo", operation: "chart" },
  );
}
