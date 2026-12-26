import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import type { Stance } from "@/lib/agents/schemas";
import { SHOWCASE_SYMBOLS, SHOWCASE_TICKERS } from "@/lib/data/showcase";
import { publicDb } from "./db";
import { shortName } from "./format";
import { tradingDayOf } from "./report";

export type Case = {
  stance: Stance;
  borderline: boolean;
  bull: number;
  bear: number;
  /** What the latest run gave, if that wasn't enough to change the stance. */
  lean?: Stance;
  asOf: string;
};

export type DocketEntry = {
  symbol: string;
  name: string;
  /** Latest stored price, its change on the day (0.01 = 1%) and its date. */
  price?: { now: number; change: number | null; asOf: string };
  /** A year of closes, about one a week, oldest first. */
  trend: number[];
  /** Missing until the stock has had its trial. */
  verdict?: Case;
};

export type Docket = {
  /** Stocks with a verdict first. */
  entries: DocketEntry[];
  /** The symbol of today's case: another stock with a verdict each day. */
  featured?: string;
};

const DAY_MS = 86_400_000;

type Row = {
  ticker: string;
  as_of: string | null;
  stance: string;
  borderline: unknown;
  lean: string | null;
  scores: unknown;
};

function toCase(r: Row, closes: { date: string }[]): Case {
  const { bull, bear } = r.scores as { bull: number; bear: number };
  return {
    stance: r.stance as Stance,
    // A split vote says nothing about a stance that was kept from before.
    borderline: r.borderline === true && !r.lean,
    ...(r.lean ? { lean: r.lean as Stance } : {}),
    bull,
    bear,
    asOf: r.as_of ? tradingDayOf(r.as_of, closes) : "",
  };
}

/** The showcase stocks as the landing page lists them. Null when the database didn't answer. */
export async function loadDocket(): Promise<Docket | null> {
  "use cache";
  cacheTag("docket");
  const tickers = [...SHOWCASE_TICKERS];
  try {
    const db = publicDb();
    const yearAgo = new Date(Date.now() - 365 * DAY_MS)
      .toISOString()
      .slice(0, 10);
    const [stocks, snapshots, reports, ...closes] = await Promise.all([
      db.from("stocks").select("ticker, name").in("ticker", tickers),
      db
        .from("snapshots")
        .select("ticker, as_of, price, day_change_pct")
        .in("ticker", tickers)
        .order("as_of", { ascending: false })
        .limit(tickers.length * 7),
      db
        .from("reports")
        .select(
          "ticker, as_of, stance:judge->>stance, borderline:judge->borderline, scores:judge->scores, lean:judge->kept_stance->>lean",
        )
        .in("ticker", tickers)
        .in("status", ["completed", "completed_with_warnings"])
        // Prompts before v8 stored another verdict format.
        .not("judge->judge_stance", "is", null)
        .order("created_at", { ascending: false })
        .limit(300),
      // One by one: the API returns at most 1,000 rows a request.
      ...tickers.map((t) =>
        db
          .from("price_history")
          .select("date, close")
          .eq("ticker", t)
          .gte("date", yearAgo)
          .order("date"),
      ),
    ]);
    for (const { error } of [stocks, snapshots, reports, ...closes])
      if (error) throw new Error(`db read docket: ${error.message}`);

    const rows = (reports.data ?? []) as unknown as Row[];
    const entries = SHOWCASE_SYMBOLS.map((symbol, i): DocketEntry => {
      const ticker = tickers[i]!;
      const snap = snapshots.data?.find((s) => s.ticker === ticker);
      const report = rows.find((r) => r.ticker === ticker);
      const name = stocks.data?.find((s) => s.ticker === ticker)?.name;
      const year = closes[i]?.data ?? [];
      return {
        symbol,
        name: shortName(name ?? symbol),
        ...(snap?.price
          ? {
              price: {
                now: snap.price,
                change: snap.day_change_pct,
                asOf: tradingDayOf(snap.as_of, year),
              },
            }
          : {}),
        trend: year
          .filter((_, k) => (year.length - 1 - k) % 5 === 0)
          .map((c) => c.close),
        ...(report ? { verdict: toCase(report, year) } : {}),
      };
    });
    const tried = entries.filter((e) => e.verdict);
    // Changes at midnight in India.
    const today = Math.floor((Date.now() + 5.5 * 3_600_000) / DAY_MS);
    cacheLife("hours");
    return {
      entries: [...tried, ...entries.filter((e) => !e.verdict)],
      featured: tried[today % tried.length]?.symbol,
    };
  } catch (e) {
    console.error(e);
    // Too short to be stored in a build: the page asks again on each request.
    cacheLife("seconds");
    return null;
  }
}
