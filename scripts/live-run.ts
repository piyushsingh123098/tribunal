/**
 * Hold one live trial that a visitor asked for (docs/adr/001-live-runs.md).
 *
 *   pnpm live:run --run <id>    the id of a waiting row in live_runs
 *
 * Started by the site through .github/workflows/live-run.yml.
 */
import { existsSync } from "node:fs";
import { parseArgs } from "node:util";
import { symbolOf } from "@/lib/data/ticker";
import { getAdminClient } from "@/lib/db/server";
import { holdLiveTrial } from "@/lib/live/run";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

/** Tell the site to show the report now. The pages that watched ask too. */
async function refresh(ticker: string) {
  const site = process.env.SITE_URL;
  if (!site) return;
  const url = new URL(
    `/api/tribunal/${encodeURIComponent(symbolOf(ticker))}/refresh`,
    site,
  );
  try {
    const res = await fetch(url, {
      method: "POST",
      signal: AbortSignal.timeout(20_000),
    });
    console.log(`refresh: HTTP ${res.status}`);
  } catch (e) {
    // The page still updates by itself within the hour.
    console.error("refresh failed:", e);
  }
}

async function main() {
  const { values } = parseArgs({
    args: process.argv.slice(2).filter((a) => a !== "--"),
    options: { run: { type: "string" } },
  });
  if (!values.run) throw new Error("usage: pnpm live:run --run <id>");
  const { ticker, saved } = await holdLiveTrial(values.run, getAdminClient());
  console.log(`${ticker}: ${saved ? "report saved" : "no report"}`);
  if (saved) await refresh(ticker);
  process.exitCode = saved ? 0 : 1;
}

main().catch((e: unknown) => {
  console.error(e);
  process.exitCode = 1;
});
