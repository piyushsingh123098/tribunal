import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cacheLife, cacheTag } from "next/cache";
import { InvalidTickerError, TickerNotFoundError } from "@/lib/data/errors";
import { buildDataPack } from "@/lib/data/pack";
import { normalizeTicker, symbolOf } from "@/lib/data/ticker";
import type { Database } from "@/lib/db/types";
import { isDue } from "@/lib/live/due";
import { publicDb } from "./db";
import {
  toPackView,
  toReportView,
  type Close,
  type PackView,
  type ReportView,
  type StoredReport,
} from "./report";

export type StockPage =
  /** `due`: there is newer data, so a new trial may be held. */
  | { kind: "report"; report: ReportView; madeAt: string; due: boolean }
  /** Data, but nobody has argued over it yet. */
  | { kind: "data"; pack: PackView }
  /** Could be an NSE symbol, but nothing is stored for it. */
  | { kind: "new"; symbol: string }
  /** Can't be an NSE symbol. */
  | { kind: "unknown" }
  /** The database didn't answer. */
  | { kind: "offline" };

const YEAR_MS = 365 * 86_400_000;

/** The year of daily closes up to the data's date. Null if they can't be read. */
async function readCloses(
  db: SupabaseClient<Database>,
  ticker: string,
  asOf: string,
): Promise<Close[] | null> {
  const from = new Date(Date.parse(asOf) - YEAR_MS).toISOString().slice(0, 10);
  const { data, error } = await db
    .from("price_history")
    .select("date, close")
    .eq("ticker", ticker)
    .gte("date", from)
    .lte("date", asOf)
    .order("date");
  if (error) console.error(`db read price_history: ${error.message}`);
  return data;
}

/** The date of the newest stored data. Null if it can't be read. */
async function readLatestDate(db: SupabaseClient<Database>, ticker: string) {
  const { data, error } = await db
    .from("snapshots")
    .select("as_of")
    .eq("ticker", ticker)
    .order("as_of", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) console.error(`db read snapshots: ${error.message}`);
  return data?.as_of ?? null;
}

/**
 * A stock's newest report, or just its data, read with the publishable key.
 * Reports change weekly and data daily, so a page is at most an hour behind.
 */
export async function loadStock(symbol: string): Promise<StockPage> {
  "use cache";
  let ticker: string;
  try {
    ticker = normalizeTicker(decodeURIComponent(symbol));
  } catch (e) {
    cacheLife("max");
    if (e instanceof InvalidTickerError || e instanceof URIError)
      return { kind: "unknown" };
    throw e;
  }
  cacheTag(`stock:${ticker}`);

  try {
    const db = publicDb();
    const { data, error } = await db
      .from("reports")
      .select("*")
      .eq("ticker", ticker)
      .in("status", ["completed", "completed_with_warnings"])
      // Prompts before v8 stored another verdict format.
      .not("judge->judge_stance", "is", null)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw new Error(`db read reports: ${error.message}`);
    const stored = data as unknown as
      (StoredReport & { created_at: string }) | null;
    const pack = stored?.data_pack ?? (await buildDataPack(ticker, db));
    const closes = await readCloses(db, ticker, pack.asOf);
    const latest = stored && (await readLatestDate(db, ticker));
    // Without its chart the page still works, but tries again soon.
    if (closes) cacheLife("hours");
    else cacheLife("minutes");
    return stored
      ? {
          kind: "report",
          report: toReportView(stored, closes ?? []),
          madeAt: stored.created_at,
          due: isDue(ticker, { asOf: pack.asOf }, latest),
        }
      : { kind: "data", pack: toPackView(pack, closes ?? []) };
  } catch (e) {
    if (e instanceof TickerNotFoundError) {
      cacheLife("hours");
      return { kind: "new", symbol: symbolOf(ticker) };
    }
    console.error(e);
    // Too short to be stored in a build: the page asks again on each request.
    cacheLife("seconds");
    return { kind: "offline" };
  }
}
