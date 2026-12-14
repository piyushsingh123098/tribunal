/**
 * Validate data/bank-metrics.json and upsert it into bank_metrics.
 *   pnpm import:banks            validate + import
 *   pnpm import:banks --check    validate only (no DB)
 */
import { existsSync, readFileSync } from "node:fs";
import { BankMetricsValidationError, parseBankMetrics } from "@/lib/data/banks";
import { getAdminClient } from "@/lib/db/server";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const FILE =
  process.argv.find((a) => a.endsWith(".json")) ?? "data/bank-metrics.json";
const CHECK_ONLY = process.argv.includes("--check");

async function main() {
  let json: unknown;
  try {
    json = JSON.parse(readFileSync(FILE, "utf8"));
  } catch (e) {
    throw new Error(
      `Cannot read ${FILE}: ${e instanceof Error ? e.message : String(e)}`,
    );
  }
  const { entries, placeholders } = parseBankMetrics(json);
  for (const p of placeholders)
    console.log(
      `skip  ${p.ticker}: all metrics null (placeholder, fill it from the filing)`,
    );
  for (const e of entries)
    console.log(`valid ${e.ticker} ${e.period} (period end ${e.period_end})`);
  if (CHECK_ONLY || entries.length === 0) {
    console.log(
      `\n${entries.length} entr${entries.length === 1 ? "y" : "ies"} to import, ${placeholders.length} placeholder(s).${CHECK_ONLY ? " (--check: nothing written)" : ""}`,
    );
    return;
  }
  const db = getAdminClient();
  const { error } = await db.from("bank_metrics").upsert(
    entries.map((e) => ({ ...e, imported_at: new Date().toISOString() })),
    { onConflict: "ticker,period" },
  );
  if (error) throw new Error(`db upsert bank_metrics: ${error.message}`);
  console.log(
    `\nImported ${entries.length} entr${entries.length === 1 ? "y" : "ies"}; ${placeholders.length} placeholder(s) skipped.`,
  );
}

main().catch((e: unknown) => {
  console.error(
    e instanceof BankMetricsValidationError ? `\n${e.message}\n` : e,
  );
  process.exitCode = 1;
});
