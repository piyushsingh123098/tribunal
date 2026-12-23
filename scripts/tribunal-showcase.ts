/**
 * Run the tribunal for every showcase stock, one at a time.
 *
 *   pnpm tribunal:showcase [--force]
 *
 * Runs every Sunday after ingest (.github/workflows/showcase.yml). callLLM's
 * limiter enforces the per-minute limits; the pause lets the token window empty
 * so each report starts on the primary model. Daily limits still apply: Groq's
 * free tier allows 200,000 tokens a day, about 4 reports with three votes, so
 * most of a full run is on Gemini.
 */
import { existsSync } from "node:fs";
import { runTribunal } from "@/lib/agents/tribunal";
import { errorMessage } from "@/lib/data/errors";
import { SHOWCASE_TICKERS } from "@/lib/data/showcase";
import { parseIngestArgs } from "./ingest-args";
import { textTable } from "./report";
import { totalTokens, verificationLines } from "./tribunal-format";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const PAUSE_MS = 60_000;

async function main() {
  const { force } = parseIngestArgs();
  const rows: (string | number)[][] = [];
  let spent = 0;
  let pause = false;

  for (const [i, ticker] of SHOWCASE_TICKERS.entries()) {
    if (pause) await new Promise((r) => setTimeout(r, PAUSE_MS));
    pause = true;
    console.log(`[${i + 1}/${SHOWCASE_TICKERS.length}] ${ticker}`);
    try {
      const r = await runTribunal(ticker, { force });
      if (r.cached) pause = false;
      const tokens = totalTokens(r);
      if (!r.cached) spent += tokens;
      rows.push([
        ticker,
        r.cached ? `${r.status} (cached)` : r.status,
        r.judge?.stance ?? "-",
        r.judge?.confidence ?? "-",
        verificationLines(r).length,
        tokens,
        Math.round(r.durationMs / 1000),
      ]);
    } catch (e) {
      rows.push([ticker, `error: ${errorMessage(e)}`, "-", "-", 0, 0, 0]);
    }
  }

  console.log(
    `\n${textTable(["ticker", "status", "stance", "confidence", "caught", "tokens", "seconds"], rows)}`,
  );
  console.log(`\nTokens used in this run: ${spent}`);
  process.exitCode = rows.some((r) => r[2] !== "-") ? 0 : 1;
}

main().catch((e: unknown) => {
  console.error(e);
  process.exitCode = 1;
});
