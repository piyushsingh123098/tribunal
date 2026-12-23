/**
 * Fill price_history with the last 13 months of daily closes. Ingest keeps it
 * up to date after that; this touches no snapshots, news or reports.
 *
 *   pnpm prices:backfill                 all showcase stocks
 *   pnpm prices:backfill --ticker IEX    one stock
 */
import { existsSync } from "node:fs";
import { errorMessage } from "@/lib/data/errors";
import { savePrices } from "@/lib/data/prices";
import { SHOWCASE_TICKERS } from "@/lib/data/showcase";
import { normalizeTicker } from "@/lib/data/ticker";
import { fetchHistory } from "@/lib/data/yahoo";
import { getAdminClient } from "@/lib/db/server";
import { parseIngestArgs } from "./ingest-args";
import { textTable } from "./report";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const PAUSE_MS = 1000; // be gentle with free sources

async function main() {
  const { ticker } = parseIngestArgs();
  const tickers = ticker ? [normalizeTicker(ticker)] : [...SHOWCASE_TICKERS];
  const db = getAdminClient();
  const rows: (string | number)[][] = [];
  for (const [i, t] of tickers.entries()) {
    if (i > 0) await new Promise((r) => setTimeout(r, PAUSE_MS));
    try {
      const bars = await fetchHistory(t);
      const saved = await savePrices(db, t, bars);
      rows.push([t, saved, bars[0]!.date, bars.at(-1)!.date]);
    } catch (e) {
      rows.push([t, `failed: ${errorMessage(e)}`, "-", "-"]);
      process.exitCode = 1;
    }
  }
  console.log(textTable(["ticker", "closes", "from", "to"], rows));
}

main().catch((e: unknown) => {
  console.error(e);
  process.exitCode = 1;
});
