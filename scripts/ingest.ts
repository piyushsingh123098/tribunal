/**
 * Ingest showcase stocks (or one ticker) into Supabase.
 *
 *   pnpm ingest                  all showcase stocks, one at a time
 *   pnpm ingest --ticker IEX     one stock
 *   pnpm ingest --force          re-fetch even if today's snapshot exists
 *
 * Exit code is non-zero only if EVERY ticker failed.
 */
import { existsSync } from "node:fs";
import { parseArgs } from "node:util";
import { ingestTicker, type IngestResult } from "@/lib/data/ingest";
import { SHOWCASE_TICKERS } from "@/lib/data/showcase";
import { getAdminClient } from "@/lib/db/server";

// Locally read .env.local; in GitHub Actions the env comes from secrets.
// (Env validation is lazy, so loading here is early enough.)
if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const PAUSE_MS = 1500; // be gentle with free sources

const { values } = parseArgs({
  options: {
    ticker: { type: "string", short: "t" },
    force: { type: "boolean", short: "f", default: false },
  },
});

async function main() {
  const tickers = values.ticker ? [values.ticker] : [...SHOWCASE_TICKERS];
  const db = getAdminClient();
  const results: IngestResult[] = [];

  for (const [i, t] of tickers.entries()) {
    if (i > 0) await new Promise((r) => setTimeout(r, PAUSE_MS));
    const r = await ingestTicker(t, { force: values.force, db });
    console.log(
      `[${i + 1}/${tickers.length}] ${r.ticker}: ${r.fresh ? "fresh" : r.status}`,
    );
    for (const e of r.errors) console.log(`    ! ${e}`);
    results.push(r);
  }

  console.log("");
  console.table(
    results.map((r) => ({
      ticker: r.ticker,
      status: r.fresh ? "fresh" : r.status,
      missing: r.fresh
        ? "-"
        : r.missingFields.length
          ? r.missingFields.join(", ")
          : "none",
      "new news": r.fresh ? "-" : r.newsCount,
    })),
  );

  const failed = results.filter((r) => r.status === "failed").length;
  console.log(`\n${results.length - failed}/${results.length} succeeded.`);
  process.exitCode = failed === results.length ? 1 : 0;
}

main().catch((e: unknown) => {
  console.error(e);
  process.exitCode = 1;
});
