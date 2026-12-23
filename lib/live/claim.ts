import "server-only";
import { createHmac } from "node:crypto";
import { SHOWCASE_TICKERS } from "@/lib/data/showcase";
import { TickerNotFoundError } from "@/lib/data/errors";
import { symbolOf } from "@/lib/data/ticker";
import { fetchQuote, istDate } from "@/lib/data/yahoo";
import type { AdminClient } from "@/lib/db/server";
import { isDue } from "./due";
import type { Launch } from "./launch";

/** What the visitor is told about their request. */
export type Convened =
  | { state: "started" | "joined"; run: string }
  /** A report on the latest data exists already. */
  | { state: "cached" }
  /** Another stock's trial is on. */
  | { state: "busy"; symbol: string }
  | { state: "visitor_limit" | "day_limit"; limit: number }
  | { state: "no_such_stock" }
  | { state: "closed" };

export type Limits = { perVisitor: number; perDay: number };

/** Can't be turned back into the address, or linked to the same visitor on another day. */
export const visitorHash = (ip: string, key: string, now = new Date()) =>
  createHmac("sha256", key)
    .update(`${istDate(now)}|${ip}`)
    .digest("hex");

/** The newest report that pages can show, and the newest data's date. */
async function readStanding(db: AdminClient, ticker: string) {
  const [report, data] = await Promise.all([
    db
      .from("reports")
      .select("as_of")
      .eq("ticker", ticker)
      .in("status", ["completed", "completed_with_warnings"])
      .not("judge->judge_stance", "is", null)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    db
      .from("snapshots")
      .select("as_of")
      .eq("ticker", ticker)
      .order("as_of", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  for (const { error } of [report, data])
    if (error) throw new Error(`db read standing: ${error.message}`);
  return {
    asOf: report.data?.as_of ?? null,
    latestData: data.data?.as_of ?? null,
  };
}

/** Set a run aside so that it doesn't count, e.g. when no job could be started. */
export async function cancelRun(db: AdminClient, run: string) {
  const { error } = await db
    .from("live_runs")
    .update({
      status: "failed",
      counts: false,
      finished_at: new Date().toISOString(),
    })
    .eq("id", run);
  if (error) console.error(`db cancel run: ${error.message}`);
}

/** Start a live trial for this stock, or say why not. */
export async function convene(
  ticker: string,
  visitor: string,
  {
    db,
    launch,
    limits,
    quote = fetchQuote,
  }: {
    db: AdminClient;
    launch: Launch | null;
    limits: Limits;
    /** Injected in tests. */
    quote?: (ticker: string) => Promise<unknown>;
  },
): Promise<Convened> {
  const { asOf, latestData } = await readStanding(db, ticker);
  if (asOf && !isDue(ticker, { asOf }, latestData)) return { state: "cached" };
  if (!launch) return { state: "closed" };

  // Never seen here: make sure it exists before it uses up one of the day's runs.
  if (!latestData && !SHOWCASE_TICKERS.includes(ticker)) {
    try {
      await quote(ticker);
    } catch (e) {
      if (e instanceof TickerNotFoundError) return { state: "no_such_stock" };
      throw e;
    }
  }

  const { data, error } = await db
    .rpc("claim_live_run", {
      p_ticker: ticker,
      p_visitor: visitor,
      p_per_visitor: limits.perVisitor,
      p_per_day: limits.perDay,
    })
    .single();
  if (error) throw new Error(`db claim run: ${error.message}`);
  switch (data.outcome) {
    case "joined":
      return { state: "joined", run: data.run_id };
    case "busy":
      return { state: "busy", symbol: symbolOf(data.run_ticker) };
    case "visitor_limit":
      return { state: "visitor_limit", limit: limits.perVisitor };
    case "day_limit":
      return { state: "day_limit", limit: limits.perDay };
  }
  try {
    await launch(data.run_id);
  } catch (e) {
    console.error(e);
    await cancelRun(db, data.run_id);
    return { state: "closed" };
  }
  return { state: "started", run: data.run_id };
}
