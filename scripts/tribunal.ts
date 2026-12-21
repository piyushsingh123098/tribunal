/**
 * Run the Bull/Bear/Judge debate for one stock and print the report.
 *
 *   pnpm tribunal --ticker IEX            cached if this snapshot was judged
 *   pnpm tribunal --ticker IEX --force    debate again
 */
import { existsSync } from "node:fs";
import { runTribunal } from "@/lib/agents/tribunal";
import { parseIngestArgs } from "./ingest-args";
import { formatReport } from "./tribunal-format";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

async function main() {
  const { ticker, force } = parseIngestArgs();
  if (!ticker) throw new Error("usage: pnpm tribunal --ticker IEX [--force]");
  const report = await runTribunal(ticker, { force });
  console.log(`\n${formatReport(report)}`);
  process.exitCode = report.status === "failed" ? 1 : 0;
}

main().catch((e: unknown) => {
  console.error(e);
  process.exitCode = 1;
});
