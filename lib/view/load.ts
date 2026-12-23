import "server-only";
import { createClient } from "@supabase/supabase-js";
import { cacheLife, cacheTag } from "next/cache";
import { InvalidTickerError, TickerNotFoundError } from "@/lib/data/errors";
import { buildDataPack } from "@/lib/data/pack";
import { normalizeTicker } from "@/lib/data/ticker";
import type { Database } from "@/lib/db/types";
import { getPublicEnv } from "@/lib/env.public";
import {
  toPackView,
  toReportView,
  type PackView,
  type ReportView,
  type StoredReport,
} from "./report";

export type StockPage =
  | { kind: "report"; report: ReportView }
  /** Data, but nobody has argued over it yet. */
  | { kind: "data"; pack: PackView }
  | { kind: "unknown" }
  /** The database didn't answer. */
  | { kind: "offline" };

const TIMEOUT_MS = 8_000;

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
    const env = getPublicEnv();
    const db = createClient<Database>(
      env.NEXT_PUBLIC_SUPABASE_URL,
      env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
      {
        auth: { persistSession: false },
        global: {
          fetch: (url, init) =>
            fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) }),
        },
      },
    );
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
    const page: StockPage = data
      ? {
          kind: "report",
          report: toReportView(data as unknown as StoredReport),
        }
      : { kind: "data", pack: toPackView(await buildDataPack(ticker, db)) };
    cacheLife("hours");
    return page;
  } catch (e) {
    if (e instanceof TickerNotFoundError) {
      cacheLife("hours");
      return { kind: "unknown" };
    }
    console.error(e);
    // Too short to be stored in a build: the page asks again on each request.
    cacheLife("seconds");
    return { kind: "offline" };
  }
}
