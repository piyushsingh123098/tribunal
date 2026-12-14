import type { AdminClient } from "@/lib/db/server";
import type { Database, Json } from "@/lib/db/types";
import { errorMessage, TickerNotFoundError } from "./errors";
import { computeMetrics, type Bar } from "./metrics";
import { fetchNews, type NewsItemWithHash } from "./news";
import { SHOWCASE_TICKERS } from "./showcase";
import { normalizeTicker, symbolOf } from "./ticker";
import {
  fetchFundamentals,
  fetchHistory,
  fetchQuote,
  istDate,
  type FundamentalsData,
  type QuoteData,
} from "./yahoo";

type SnapshotInsert = Database["public"]["Tables"]["snapshots"]["Insert"];

export type IngestStatus = "ok" | "partial" | "failed";

export type IngestResult = {
  ticker: string;
  status: IngestStatus;
  /** True when today's snapshot already existed and nothing was fetched. */
  fresh: boolean;
  missingFields: string[];
  newsCount: number;
  errors: string[];
};

/** Snapshot columns that hold metrics (everything except keys/raw/timestamps). */
export const SNAPSHOT_METRIC_FIELDS = [
  "price",
  "prev_close",
  "day_change_pct",
  "week52_high",
  "week52_low",
  "market_cap",
  "pe",
  "pb",
  "ev_ebitda",
  "dividend_yield",
  "roe",
  "roce",
  "operating_margin",
  "net_margin",
  "debt_to_equity",
  "current_ratio",
  "revenue_growth_yoy",
  "earnings_growth_yoy",
  "return_1m",
  "return_6m",
  "return_1y",
  "dma_50",
  "dma_200",
  "volatility_1y",
  "max_drawdown_1y",
  "pos_in_52w_range",
] as const;

export type SnapshotMetricField = (typeof SNAPSHOT_METRIC_FIELDS)[number];
export type SnapshotMetrics = Record<SnapshotMetricField, number | null>;

/** Pure: merge whatever data we got into one snapshot row's metric columns. */
export function buildSnapshotMetrics(
  quote: QuoteData | null,
  f: FundamentalsData | null,
  history: Bar[] | null,
): SnapshotMetrics {
  const derived = computeMetrics(history ?? [], {
    price: quote?.price ?? null,
    week52Low: quote?.week52Low ?? null,
    week52High: quote?.week52High ?? null,
  });
  return {
    price: quote?.price ?? null,
    prev_close: quote?.prevClose ?? null,
    day_change_pct: quote?.dayChangePct ?? null,
    week52_high: quote?.week52High ?? null,
    week52_low: quote?.week52Low ?? null,
    market_cap: quote?.marketCap ?? null,
    pe: f?.pe ?? null,
    pb: f?.pb ?? null,
    ev_ebitda: f?.evEbitda ?? null,
    dividend_yield: f?.dividendYield ?? null,
    roe: f?.roe ?? null,
    roce: f?.roce ?? null,
    operating_margin: f?.operatingMargin ?? null,
    net_margin: f?.netMargin ?? null,
    debt_to_equity: f?.debtToEquity ?? null,
    current_ratio: f?.currentRatio ?? null,
    revenue_growth_yoy: f?.revenueGrowthYoy ?? null,
    earnings_growth_yoy: f?.earningsGrowthYoy ?? null,
    // With no history at all, derived metrics stay null.
    ...(history ? derived : computeMetrics([])),
  };
}

export function missingFields(m: SnapshotMetrics): string[] {
  return SNAPSHOT_METRIC_FIELDS.filter((k) => m[k] === null);
}

/** Today's date in IST: one snapshot per stock per IST day. */
export function todayIst(now = new Date()): string {
  return istDate(now);
}

const log = (msg: string) => console.log(`[ingest] ${msg}`);

/**
 * Fetch, compute and store one stock. Never throws: every failure is
 * reported in the result, and whatever succeeded is still saved.
 */
export async function ingestTicker(
  input: string,
  opts: { force?: boolean; db: AdminClient; now?: Date },
): Promise<IngestResult> {
  const { db, force = false, now = new Date() } = opts;
  const errors: string[] = [];
  const result = (
    ticker: string,
    status: IngestStatus,
    extra: Partial<IngestResult> = {},
  ): IngestResult => ({
    ticker,
    status,
    fresh: false,
    missingFields: [],
    newsCount: 0,
    errors,
    ...extra,
  });

  // 1. Normalise
  let ticker: string;
  try {
    ticker = normalizeTicker(input);
  } catch (e) {
    errors.push(errorMessage(e));
    return result(input, "failed");
  }
  const asOf = todayIst(now);

  // 2. Skip if fresh
  const existing = await db
    .from("snapshots")
    .select("id")
    .eq("ticker", ticker)
    .eq("as_of", asOf)
    .maybeSingle();
  if (existing.error) {
    errors.push(`db read snapshots: ${existing.error.message}`);
    return result(ticker, "failed");
  }
  if (existing.data && !force) {
    log(`${ticker} fresh (snapshot for ${asOf} exists)`);
    return result(ticker, "ok", { fresh: true });
  }

  const stockRow = await db
    .from("stocks")
    .select("name")
    .eq("ticker", ticker)
    .maybeSingle();
  const knownName = stockRow.data?.name ?? null;

  // 3. Fetch in parallel. News needs the company name: use the stored one,
  //    else wait for the quote (still concurrent with fundamentals/history).
  const quoteP = fetchQuote(ticker);
  const fundP = fetchFundamentals(ticker);
  const histP = fetchHistory(ticker);
  const newsP = (async () => {
    const seenHashes = await recentTitleHashes(db, ticker, now);
    const quoted = knownName ? null : await quoteP.catch(() => null);
    const name = knownName ?? quoted?.data.name ?? symbolOf(ticker);
    return fetchNews(name, { now, seenHashes });
  })();
  const [quoteR, fundR, histR, newsR] = await Promise.allSettled([
    quoteP,
    fundP,
    histP,
    newsP,
  ]);

  const settled = <T>(r: PromiseSettledResult<T>, label: string): T | null => {
    if (r.status === "fulfilled") return r.value;
    errors.push(`${label}: ${errorMessage(r.reason)}`);
    return null;
  };
  const quote = settled(quoteR, "quote");
  const fund = settled(fundR, "fundamentals");
  const history = settled(histR, "history");
  const news = settled(newsR, "news");

  const notFound = [quoteR, fundR, histR].every(
    (r) => r.status === "rejected" && r.reason instanceof TickerNotFoundError,
  );
  if (notFound) return result(ticker, "failed");
  if (!quote && !fund && !history) {
    // Yahoo is down. If the stock is already known, still keep the news.
    if (knownName && news) {
      const before = errors.length;
      const saved = await saveNews(db, ticker, news, errors);
      return result(ticker, errors.length === before ? "partial" : "failed", {
        newsCount: saved,
      });
    }
    return result(ticker, "failed");
  }

  // 4. Compute
  const metrics = buildSnapshotMetrics(
    quote?.data ?? null,
    fund?.data ?? null,
    history,
  );
  const missing = missingFields(metrics);

  // 5. Store: stocks → snapshot → news
  const name =
    quote?.data.name ?? fund?.data.name ?? knownName ?? symbolOf(ticker);
  const stockUpsert = await db.from("stocks").upsert(
    {
      ticker,
      symbol: symbolOf(ticker),
      name,
      // Don't wipe a known sector with null when fundamentals failed.
      ...(fund
        ? { sector: fund.data.sector, industry: fund.data.industry }
        : {}),
      ...(SHOWCASE_TICKERS.includes(ticker) ? { is_showcase: true } : {}),
    },
    { onConflict: "ticker" },
  );
  if (stockUpsert.error) {
    errors.push(`db upsert stocks: ${stockUpsert.error.message}`);
    return result(ticker, "failed", { missingFields: missing });
  }

  const snapshot: SnapshotInsert = {
    ticker,
    as_of: asOf,
    ...metrics,
    raw: toJson({
      quote: quote?.raw ?? null,
      summary: fund?.raw ?? null,
      history: history
        ? {
            bars: history.length,
            from: history[0]?.date,
            to: history.at(-1)?.date,
          }
        : null,
      fetchedAt: now.toISOString(),
    }),
  };
  const snap = await db
    .from("snapshots")
    .upsert(snapshot, { onConflict: "ticker,as_of" });
  if (snap.error) {
    errors.push(`db upsert snapshots: ${snap.error.message}`);
    return result(ticker, "failed", { missingFields: missing });
  }

  const newsCount = news ? await saveNews(db, ticker, news, errors) : 0;

  const status: IngestStatus = errors.length === 0 ? "ok" : "partial";
  return result(ticker, status, { missingFields: missing, newsCount });
}

/** Insert news (duplicate URLs ignored). Returns how many were sent; errors are collected. */
async function saveNews(
  db: AdminClient,
  ticker: string,
  news: NewsItemWithHash[],
  errors: string[],
): Promise<number> {
  if (news.length === 0) return 0;
  const ins = await db.from("news").upsert(news.map(toNewsRow(ticker)), {
    onConflict: "url",
    ignoreDuplicates: true,
  });
  if (ins.error) {
    errors.push(`db upsert news: ${ins.error.message}`);
    return 0;
  }
  return news.length;
}

function toNewsRow(ticker: string) {
  return (n: NewsItemWithHash) => ({
    ticker,
    headline: n.headline,
    source: n.source,
    url: n.url,
    published_at: n.publishedAt.toISOString(),
    title_hash: n.titleHash,
  });
}

/** Title hashes already stored for this ticker in the last 30 days (cross-run dedupe). */
async function recentTitleHashes(
  db: AdminClient,
  ticker: string,
  now: Date,
): Promise<Set<string>> {
  const since = new Date(now.getTime() - 31 * 86_400_000).toISOString();
  const { data } = await db
    .from("news")
    .select("title_hash")
    .eq("ticker", ticker)
    .gte("published_at", since);
  return new Set((data ?? []).map((r) => r.title_hash));
}

/** Round-trip through JSON so Dates become strings and undefined is dropped. */
function toJson(v: unknown): Json {
  return JSON.parse(JSON.stringify(v)) as Json;
}
