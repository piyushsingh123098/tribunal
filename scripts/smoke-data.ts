/**
 * Copies a few public rows into tests/smoke/db.json, which the smoke tests'
 * stand-in database serves. Reads with the publishable key, like any visitor.
 *
 *   pnpm smoke:data
 */
import { existsSync, writeFileSync } from "node:fs";
import { getPublicEnv } from "@/lib/env.public";
import type { Row } from "@/tests/smoke/db";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const REPORT = "IEX.NS";
const DATA_ONLY = "TCS.NS";
const BOTH = `in.(${REPORT},${DATA_ONLY})`;

async function main() {
  const env = getPublicEnv();
  const read = async (query: string) => {
    const res = await fetch(
      `${env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/${query}`,
      {
        headers: { apikey: env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY },
        signal: AbortSignal.timeout(15_000),
      },
    );
    if (!res.ok) throw new Error(`${query}: HTTP ${res.status}`);
    return (await res.json()) as Row[];
  };
  const newest = (ticker: string) =>
    read(`snapshots?ticker=eq.${ticker}&order=as_of.desc&limit=1`);
  const db = {
    reports: await read(
      `reports?ticker=eq.${REPORT}&status=in.(completed,completed_with_warnings)&order=created_at.desc&limit=1`,
    ),
    stocks: await read("stocks?order=ticker"),
    snapshots: [...(await newest(REPORT)), ...(await newest(DATA_ONLY))],
    news: await read(
      `news?ticker=eq.${DATA_ONLY}&order=published_at.desc&limit=12`,
    ),
    bank_metrics: [],
    price_history: await read(`price_history?ticker=${BOTH}&order=date`),
    live_runs: [],
  };
  writeFileSync("tests/smoke/db.json", `${JSON.stringify(db)}\n`);
  for (const [table, rows] of Object.entries(db))
    console.log(`${table}: ${rows.length}`);
}

main().catch((e: unknown) => {
  console.error(e);
  process.exitCode = 1;
});
