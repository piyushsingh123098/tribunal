/** Plain-text and Markdown tables for script output, and the GitHub step summary. */
import { appendFileSync } from "node:fs";

type Cell = string | number;
const isNum = (v: Cell) => typeof v === "number";

/** Aligned text table, no index column. Numbers right-aligned. */
export function textTable(headers: string[], rows: Cell[][]): string {
  const widths = headers.map((h, i) =>
    Math.max(h.length, ...rows.map((r) => String(r[i] ?? "").length)),
  );
  const fmt = (r: Cell[]) =>
    r
      .map((v, i) =>
        isNum(v)
          ? String(v).padStart(widths[i]!)
          : String(v ?? "").padEnd(widths[i]!),
      )
      .join("  ")
      .trimEnd();
  return [
    fmt(headers),
    widths.map((w) => "-".repeat(w)).join("  "),
    ...rows.map(fmt),
  ].join("\n");
}

const mdCell = (v: Cell) => String(v).replace(/\|/g, "\\|").replace(/\n/g, " ");

export function markdownTable(headers: string[], rows: Cell[][]): string {
  const align = headers.map((_, i) =>
    rows.length && rows.every((r) => isNum(r[i]!)) ? "---:" : "---",
  );
  return [
    `| ${headers.map(mdCell).join(" | ")} |`,
    `| ${align.join(" | ")} |`,
    ...rows.map((r) => `| ${r.map(mdCell).join(" | ")} |`),
  ].join("\n");
}

/** Append Markdown to the Actions job summary; no-op outside GitHub Actions. */
export function writeStepSummary(markdown: string): void {
  const file = process.env.GITHUB_STEP_SUMMARY;
  if (file) appendFileSync(file, `${markdown}\n\n`);
}
