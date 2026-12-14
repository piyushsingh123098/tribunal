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
import { ingestTicker, type IngestResult } from "@/lib/data/ingest";
import { SHOWCASE_TICKERS } from "@/lib/data/showcase";
import { getAdminClient } from "@/lib/db/server";
import { parseIngestArgs } from "./ingest-args";
import { markdownTable, textTable, writeStepSummary } from "./report";

// Locally read .env.local; in GitHub Actions the env comes from secrets.
// (Env validation is lazy, so loading here is early enough.)
if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const PAUSE_MS = 1500; // be gentle with free sources

const values = parseIngestArgs();

async function main() {
  const tickers = values.ticker ? [values.ticker] : [...SHOWCASE_TICKERS];
  const db = getAdminClient();
  const results: IngestResult[] = [];
  if (values.force)
    console.log("--force: re-fetching even if today's snapshot exists");

  for (const [i, t] of tickers.entries()) {
    if (i > 0) await new Promise((r) => setTimeout(r, PAUSE_MS));
    const r = await ingestTicker(t, { force: values.force, db });
    console.log(
      `[${i + 1}/${tickers.length}] ${r.ticker}: ${r.fresh ? "fresh" : r.status}`,
    );
    for (const e of r.errors) console.log(`    ! ${e}`);
    results.push(r);
  }

  const headers = ["ticker", "status", "missing", "flagged", "new news"];
  const rows = results.map((r) => [
    r.ticker,
    r.fresh ? "fresh" : r.status,
    r.fresh ? "-" : r.missingFields.length,
    r.fresh ? "-" : r.flagged.length ? r.flagged.join("; ") : "none",
    r.fresh ? "-" : r.newsCount,
  ]);
  console.log(`\n${textTable(headers, rows)}`);
  const details = results.filter((r) => !r.fresh && r.missingFields.length);
  if (details.length) {
    console.log("\nMissing fields:");
    for (const r of details)
      console.log(`  ${r.ticker}: ${r.missingFields.join(", ")}`);
  }

  const failed = results.filter((r) => r.status === "failed").length;
  const verdict = `${results.length - failed}/${results.length} succeeded.`;
  console.log(`\n${verdict}`);
  writeStepSummary(
    [
      `## Ingest${values.force ? " (forced)" : ""}`,
      markdownTable(headers, rows),
      verdict,
      ...details.map(
        (r) => `- **${r.ticker}** missing: ${r.missingFields.join(", ")}`,
      ),
    ].join("\n\n"),
  );
  process.exitCode = failed === results.length ? 1 : 0;
}

main().catch((e: unknown) => {
  console.error(e);
  process.exitCode = 1;
});
