/**
 * Run the news check on known claims against the real model.
 *
 *   pnpm eval:news
 *   pnpm eval:news --fallback    only the last-resort model
 *   pnpm eval:news --backup      only Gemini's backup model
 */
import { existsSync } from "node:fs";
import { ENTAILMENT_CASES, REBUTTAL_CASES } from "@/evals/entailment-cases";
import {
  checkNewsClaims,
  checkRebuttalDescriptions,
} from "@/lib/agents/entailment";
import {
  callChecker,
  callCheckerBackup,
  callCheckerFallback,
} from "@/lib/agents/llm";
import type { DataPack } from "@/lib/data/pack";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

async function main() {
  const llm = process.argv.includes("--fallback")
    ? callCheckerFallback
    : process.argv.includes("--backup")
      ? callCheckerBackup
      : callChecker;
  let wrong = 0;
  // One call per company, batched like a real agent's claims.
  for (const company of new Set(ENTAILMENT_CASES.map((c) => c.company))) {
    const cases = ENTAILMENT_CASES.filter((c) => c.company === company);
    const headlines = [...new Set(cases.flatMap((c) => c.headlines))];
    const id = (h: string) => `N${headlines.indexOf(h) + 1}`;
    const pack: DataPack = {
      ticker: "",
      name: company,
      sector: null,
      industry: null,
      asOf: "2026-12-21",
      notes: [...new Set(cases.flatMap((c) => c.notes ?? []))],
      facts: cases
        .flatMap((c) => c.facts ?? [])
        .map((f, i) => {
          const [label = "", display = ""] = f.split(": ");
          return {
            id: `F${i + 1}`,
            label,
            display,
            value: 0,
            unit: "%",
            source: "yahoo",
            asOf: "2026-12-21",
          };
        }),
      missing: [],
      news: headlines.map((headline) => ({
        id: id(headline),
        headline,
        source: "",
        sourcesCount: 1,
        date: "2026-12-01",
        url: "",
      })),
    };
    const { checks } = await checkNewsClaims(
      pack,
      cases.map((c, i) => ({
        where: `claim ${i}`,
        text: c.claim,
        // Each company with facts has a single case, so its facts are all its own.
        evidence: [
          ...c.headlines.map(id),
          ...(c.facts ?? []).map((_, n) => `F${n + 1}`),
        ],
      })),
      llm,
    );
    checks.forEach((r, i) => {
      const c = cases[i]!;
      const ok = c.expect.includes(r.verdict);
      if (!ok) wrong++;
      console.log(
        `${ok ? "ok   " : "WRONG"} ${r.verdict} (want ${c.expect.join(" or ")}): ${c.claim}\n        ${r.reason}`,
      );
    });
  }
  const { checks } = await checkRebuttalDescriptions(
    REBUTTAL_CASES.map((c, i) => ({
      where: `item ${i}`,
      text: c.description,
      rebuttal: c.rebuttal,
    })),
    llm,
  );
  checks.forEach((r, i) => {
    const c = REBUTTAL_CASES[i]!;
    const ok = c.expect.includes(r.verdict);
    if (!ok) wrong++;
    console.log(
      `${ok ? "ok   " : "WRONG"} rebuttal ${r.verdict} (want ${c.expect.join(" or ")}): ${c.description}\n        ${r.reason}`,
    );
  });
  const total = ENTAILMENT_CASES.length + REBUTTAL_CASES.length;
  console.log(`\n${total - wrong}/${total} as expected`);
  process.exitCode = wrong ? 1 : 0;
}

main().catch((e: unknown) => {
  console.error(e);
  process.exitCode = 1;
});
