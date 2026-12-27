/**
 * Run the tribunal on one stock several times (always fresh) and compare the
 * stance code sets with the Judge's own call, run by run. Always holds all the
 * votes, also where a normal run would stop after the first. Publishes nothing.
 *
 *   pnpm eval:stability --ticker IEX --runs 3 [--provider groq|gemini]
 */
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { PROMPT_VERSION } from "@/lib/agents/config";
import { callLLM, callOnly, PROVIDER_NAMES } from "@/lib/agents/llm";
import { runTribunal, type TribunalReport } from "@/lib/agents/tribunal";
import { errorMessage } from "@/lib/data/errors";
import { markdownTable } from "./report";
import { totalTokens, voteCount } from "./tribunal-format";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const { values: args } = parseArgs({
  args: process.argv.slice(2).filter((a) => a !== "--"),
  options: {
    ticker: { type: "string" },
    runs: { type: "string", default: "3" },
    provider: { type: "string" },
  },
});
const provider = PROVIDER_NAMES.find((p) => p === args.provider);
if (args.provider && !provider)
  throw new Error(`--provider must be one of: ${PROVIDER_NAMES.join(", ")}`);
if (!args.ticker) throw new Error("--ticker is required, e.g. --ticker IEX");
const runs = Number(args.runs);
if (!Number.isInteger(runs) || runs < 1 || runs > 10)
  throw new Error("--runs must be a whole number from 1 to 10");

const RESULTS_DIR = "evals/results";

const row = (i: number, r: TribunalReport | null, error?: string) => {
  const v = r?.judge;
  if (!r || !v)
    return [
      i,
      error ?? r?.status ?? "-",
      "-",
      "-",
      "-",
      "-",
      "-",
      "-",
      "-",
      "-",
      "-",
    ];
  return [
    i,
    `**${v.stance}**`,
    voteCount(v),
    v.borderline ? "yes" : "no",
    v.weight_stance ?? "-",
    v.judge_stance ?? "-",
    `bull ${v.scores.bull}, bear ${v.scores.bear}`,
    v.confidence,
    v.decisive_factors
      .map((f) => `${f.favours} ${f.weight}: ${f.factor}`)
      .join("<br>"),
    totalTokens(r),
    [...new Set(r.usage.map((u) => u.model))].join(", "),
  ];
};

async function main() {
  const llm = provider ? callOnly(provider) : callLLM;
  const rows: (string | number)[][] = [];
  const stances: string[] = [];
  for (let i = 1; i <= runs; i++) {
    console.log(`[${i}/${runs}] ${args.ticker}`);
    try {
      const r = await runTribunal(args.ticker!, {
        force: true,
        allVotes: true,
        // Measurements, not reports for the site.
        save: false,
        llm,
      });
      const v = r.judge;
      console.log(
        `    ${r.status}: ${v ? `${v.stance} (weights: ${v.weight_stance}, Judge: ${v.judge_stance}, bull ${v.scores.bull} / bear ${v.scores.bear}, ${v.confidence}, votes: ${voteCount(v)}${v.borderline ? ", borderline" : ""})` : "no verdict"}, ${totalTokens(r)} tokens`,
      );
      if (v) stances.push(v.stance);
      rows.push(row(i, r));
    } catch (e) {
      rows.push(row(i, null, `error: ${errorMessage(e)}`));
    }
  }
  const table = markdownTable(
    [
      "Run",
      "Stance",
      "Votes",
      "Borderline",
      "Weights give",
      "Judge said",
      "Weights",
      "Confidence",
      "Decisive factors",
      "Tokens",
      "Models",
    ],
    rows,
  );
  const verdict =
    new Set(stances).size === 1 && stances.length === runs
      ? `Stable: ${stances[0]} in all ${runs} runs.`
      : `Stances: ${stances.join(", ") || "none"}.`;
  const date = new Date().toLocaleDateString("en-CA", {
    timeZone: "Asia/Kolkata",
  });
  mkdirSync(RESULTS_DIR, { recursive: true });
  let path = `${RESULTS_DIR}/stability-${date}.md`;
  for (let n = 2; existsSync(path); n++)
    path = `${RESULTS_DIR}/stability-${date}-${n}.md`;
  writeFileSync(
    path,
    `# Stance stability: ${args.ticker}, ${runs} runs\n\nPrompts ${PROMPT_VERSION}, provider ${provider ?? "default chain"}, ${new Date().toISOString()}.\n\n${verdict}\n\n${table}\n`,
  );
  console.log(`\n${verdict}\n\n${table}\n\nWrote ${path}`);
}

main().catch((e: unknown) => {
  console.error(e);
  process.exitCode = 1;
});
