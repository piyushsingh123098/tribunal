/**
 * Work out every stored verdict again from its votes, with today's stance,
 * confidence and voting rules. No model calls.
 *
 *   pnpm recompute            show what would change
 *   pnpm recompute --write    save it
 */
import { existsSync } from "node:fs";
import { parseArgs } from "node:util";
import { needsMoreVotes, republish } from "@/lib/agents/reasoning";
import type { Verdict } from "@/lib/agents/schemas";
import type { StepVerification } from "@/lib/agents/tribunal";
import type { DataPack } from "@/lib/data/pack";
import { getAdminClient } from "@/lib/db/server";
import type { Json } from "@/lib/db/types";
import { textTable } from "./report";
import { voteCount } from "./tribunal-format";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const { values: args } = parseArgs({
  args: process.argv.slice(2).filter((a) => a !== "--"),
  options: { write: { type: "boolean", default: false } },
});

const label = (v: Verdict) =>
  `${v.stance}${v.borderline ? ", borderline" : ""} (${v.confidence})`;

async function main() {
  const db = getAdminClient();
  const { data, error } = await db
    .from("reports")
    .select("id, ticker, created_at, data_pack, judge, verification")
    .not("judge->judge_votes", "is", null)
    .order("created_at");
  if (error) throw new Error(`db read reports: ${error.message}`);

  const rows: string[][] = [];
  for (const r of data) {
    const stored = r.judge as unknown as Verdict;
    const again = republish(r.data_pack as unknown as DataPack, stored);
    if (!again) continue;
    const { verdict, checks } = again;
    const changed = label(verdict) !== label(stored);
    rows.push([
      r.ticker,
      r.created_at.slice(0, 16),
      voteCount(verdict),
      label(stored),
      changed ? label(verdict) : "same",
      // What a run that may stop after its first vote would have published.
      needsMoreVotes(verdict.judge_votes![0]!)
        ? "needs all votes"
        : verdict.judge_votes![0]!.stance,
    ]);
    if (!changed || !args.write) continue;
    const verification = r.verification as unknown as Record<
      string,
      StepVerification
    >;
    const { error: failed } = await db
      .from("reports")
      .update({
        judge: verdict as unknown as Json,
        // The checks shown belong to the vote shown, which may be another now.
        ...(checks && {
          verification: {
            ...verification,
            "judge.verdict": checks,
          } as unknown as Json,
        }),
      })
      .eq("id", r.id);
    if (failed) throw new Error(`db update report: ${failed.message}`);
  }
  console.log(
    textTable(
      ["ticker", "run", "votes", "stored", "now", "first vote alone"],
      rows,
    ),
  );
  const changes = rows.filter((r) => r[4] !== "same").length;
  console.log(
    `\n${changes} of ${rows.length} change.${changes && !args.write ? " Run with --write to save." : ""}`,
  );
}

main().catch((e: unknown) => {
  console.error(e);
  process.exitCode = 1;
});
