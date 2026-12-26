/**
 * New reports for showcase stocks, one at a time.
 *
 *   pnpm tribunal:showcase             today's share (see rotation.ts)
 *   pnpm tribunal:showcase --status    only list which stocks have a report
 *   pnpm tribunal:showcase --all       every stock; far over Groq's daily limit
 *   pnpm tribunal:showcase --provider gemini   today's share on one provider only
 *
 * Runs every weekday after ingest (.github/workflows/showcase.yml). Refreshes
 * run on Groq only: if its 200,000 daily tokens are gone, the old report stays
 * and the stock is first in line the next day. A stock's first report may fall
 * back to Gemini. A refresh changes the published stance only on a clear result,
 * or on the second one in a row that leans the same way (evals/ENGINE.md).
 */
import { existsSync } from "node:fs";
import { parseArgs } from "node:util";
import { callLLM, callOnly, PROVIDER_NAMES } from "@/lib/agents/llm";
import { runTribunal } from "@/lib/agents/tribunal";
import { errorMessage } from "@/lib/data/errors";
import { SHOWCASE_TICKERS } from "@/lib/data/showcase";
import { getAdminClient } from "@/lib/db/server";
import { markdownTable, textTable, writeStepSummary } from "./report";
import { istDay, pickForToday, type Standing } from "./rotation";
import { totalTokens, verificationLines } from "./tribunal-format";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const { values: args } = parseArgs({
  args: process.argv.slice(2).filter((a) => a !== "--"),
  options: {
    all: { type: "boolean", default: false },
    status: { type: "boolean", default: false },
    provider: { type: "string" },
  },
});
const provider = PROVIDER_NAMES.find((p) => p === args.provider);
if (args.provider && !provider)
  throw new Error(`--provider must be one of: ${PROVIDER_NAMES.join(", ")}`);

/** Lets the token window empty, so each report starts on the primary model. */
const PAUSE_MS = 60_000;

type Row = Standing & { stance: string; dataFrom: string; models: string };

/** Each stock's newest report that the site can show. */
async function readStandings(): Promise<Row[]> {
  const { data, error } = await getAdminClient()
    .from("reports")
    .select(
      "ticker, created_at, as_of, model_info, stance:judge->>stance, judge_stance:judge->>judge_stance",
    )
    .in("ticker", [...SHOWCASE_TICKERS])
    .in("status", ["completed", "completed_with_warnings"])
    .order("created_at", { ascending: false });
  if (error) throw new Error(`db read reports: ${error.message}`);
  return SHOWCASE_TICKERS.map((ticker) => {
    const own = data.filter((r) => r.ticker === ticker);
    // Prompts before v8 stored another verdict format, which pages can't show.
    const r = own.find((x) => x.judge_stance !== null);
    const info = r?.model_info as { models?: string[] } | null | undefined;
    return {
      ticker,
      latest: r?.created_at ?? null,
      outdated: !r && own.length > 0,
      stance: r?.stance ?? "-",
      dataFrom: r?.as_of ?? "-",
      models: info?.models?.join(", ") ?? "-",
    };
  });
}

function printStatus(rows: Row[]) {
  const headers = ["ticker", "report made", "data from", "stance", "models"];
  const cells = rows.map((r) => [
    r.ticker,
    r.latest ? istDay(r.latest) : r.outdated ? "outdated format" : "none",
    r.dataFrom,
    r.stance,
    r.models,
  ]);
  const line = `${rows.filter((r) => r.latest).length} of ${rows.length} showcase stocks have a report.`;
  console.log(`\n${textTable(headers, cells)}\n\n${line}`);
  writeStepSummary(
    ["## Showcase reports", line, markdownTable(headers, cells)].join("\n\n"),
  );
}

async function main() {
  const standings = await readStandings();
  if (args.status) return printStatus(standings);

  const picked = args.all ? standings : pickForToday(standings);
  console.log(
    picked.length
      ? `Today: ${picked.map((s) => s.ticker).join(", ")}`
      : "Today's share is already done.",
  );
  const refresh = callOnly(provider ?? "groq");
  const first = provider ? refresh : callLLM;
  const rows: (string | number)[][] = [];
  let made = 0;
  let pause = false;

  for (const [i, { ticker, latest }] of picked.entries()) {
    if (pause) await new Promise((r) => setTimeout(r, PAUSE_MS));
    console.log(`[${i + 1}/${picked.length}] ${ticker}`);
    try {
      const r = await runTribunal(ticker, {
        llm: latest ? refresh : first,
        steady: true,
      });
      pause = !r.cached;
      if (r.judge) made++;
      rows.push([
        ticker,
        r.cached ? `${r.status} (cached)` : r.status,
        r.judge?.stance ?? "-",
        r.judge?.confidence ?? "-",
        verificationLines(r).length,
        r.cached ? 0 : totalTokens(r),
        Math.round(r.durationMs / 1000),
      ]);
      for (const e of r.cached ? [] : r.errors) console.log(`    ! ${e}`);
    } catch (e) {
      pause = true;
      rows.push([ticker, `error: ${errorMessage(e)}`, "-", "-", 0, 0, 0]);
    }
  }

  if (rows.length)
    console.log(
      `\n${textTable(["ticker", "status", "stance", "confidence", "caught", "tokens", "seconds"], rows)}`,
    );
  printStatus(await readStandings());
  // Fail only if there was work and none of it worked.
  process.exitCode = picked.length && !made ? 1 : 0;
}

main().catch((e: unknown) => {
  console.error(e);
  process.exitCode = 1;
});
