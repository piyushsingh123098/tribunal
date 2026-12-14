/**
 * Data coverage across all stored stocks: for every fact in the catalogue,
 * how many stocks have it present / missing / implausible (rejected) / not
 * applicable (e.g. EV/EBITDA for banks, NPA for non-banks).
 *   pnpm coverage
 * Reads the DB only. Also written to the GitHub Actions step summary.
 */
import { existsSync } from "node:fs";
import { classifyFacts, loadPackRows, type FactStatus } from "@/lib/data/pack";
import { getAdminClient } from "@/lib/db/server";
import { markdownTable, textTable, writeStepSummary } from "./report";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

async function main() {
  const db = getAdminClient();
  const { data: stocks, error } = await db
    .from("stocks")
    .select("ticker")
    .order("ticker");
  if (error) throw new Error(`db stocks: ${error.message}`);

  const perFact = new Map<
    string,
    { label: string; counts: Record<FactStatus, number>; gaps: string[] }
  >();
  let skipped = 0;
  for (const { ticker } of stocks ?? []) {
    let rows;
    try {
      rows = await loadPackRows(ticker, db);
    } catch {
      skipped++; // no snapshot yet
      continue;
    }
    for (const c of classifyFacts(rows.stock, rows.snapshot, rows.bank)) {
      const e = perFact.get(c.def.id) ?? {
        label:
          c.def.id === "F12" || c.def.id === "F34" || c.def.id === "F35"
            ? c.label.replace(/\(FY\d\d( vs FY\d\d)?\)/, "(latest FY)")
            : c.label,
        counts: { present: 0, missing: 0, implausible: 0, not_applicable: 0 },
        gaps: [],
      };
      e.counts[c.status]++;
      if (c.status === "missing" || c.status === "implausible")
        e.gaps.push(
          `${ticker.replace(/\.NS$/, "")}${c.status === "implausible" ? "*" : ""}`,
        );
      perFact.set(c.def.id, e);
    }
  }

  const headers = [
    "fact",
    "label",
    "present",
    "missing",
    "implausible",
    "n/a",
    "coverage",
    "gaps (* = implausible)",
  ];
  let present = 0;
  let applicable = 0;
  const rows = [...perFact.entries()].map(([id, { label, counts, gaps }]) => {
    const app = counts.present + counts.missing + counts.implausible;
    present += counts.present;
    applicable += app;
    return [
      id,
      label,
      counts.present,
      counts.missing,
      counts.implausible,
      counts.not_applicable,
      app ? `${Math.round((counts.present / app) * 100)}%` : "-",
      gaps.join(", "),
    ];
  });
  const overall = applicable ? ((present / applicable) * 100).toFixed(1) : "0";
  const summary = `Overall: ${present}/${applicable} applicable facts present (${overall}%) across ${(stocks?.length ?? 0) - skipped} stocks${skipped ? `; ${skipped} without a snapshot skipped` : ""}.`;

  console.log(textTable(headers, rows));
  console.log(`\n${summary}`);
  writeStepSummary(
    ["## Data coverage", markdownTable(headers, rows), summary].join("\n\n"),
  );
}

main().catch((e: unknown) => {
  console.error(e);
  process.exitCode = 1;
});
