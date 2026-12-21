import { z } from "zod";
import { normalizeTicker } from "./ticker";

/**
 * Curated bank metrics, typed in by hand from each bank's official quarterly
 * results (press release / investor presentation). See data/README.md.
 * Percentages are stored AS WRITTEN in the filing: 1.33 means 1.33%.
 */
export const BANK_METRIC_FIELDS = [
  "gross_npa_pct",
  "net_npa_pct",
  "nim_pct",
  "casa_ratio_pct",
  "capital_adequacy_pct",
  "advances_growth_yoy_pct",
  "deposits_growth_yoy_pct",
] as const;

export type BankMetricField = (typeof BANK_METRIC_FIELDS)[number];

/** What NIM / CASA are measured on. Optional in the file; omitted = "unstated". */
export const NIM_BASES = [
  "interest_earning_assets",
  "total_assets",
  "unstated",
] as const;
export const CASA_BASES = ["average", "period_end", "unstated"] as const;

/** Growth can be negative; ratios must be 0-100. Both are percentages. */
const pct = z
  .number()
  .min(0, "must be within 0-100")
  .max(100, "must be within 0-100")
  .nullable();
const growthPct = z
  .number()
  .min(-100, "must be within -100-100")
  .max(100, "must be within -100-100")
  .nullable();
const isoDate = z.iso.date("period_end must be a valid YYYY-MM-DD date");

const entrySchema = z
  .object({
    ticker: z.string().transform((t, ctx) => {
      try {
        return normalizeTicker(t);
      } catch {
        ctx.addIssue({ code: "custom", message: `invalid ticker "${t}"` });
        return z.NEVER;
      }
    }),
    period: z.string(),
    period_end: z.string(),
    gross_npa_pct: pct,
    net_npa_pct: pct,
    nim_pct: pct,
    nim_basis: z.enum(NIM_BASES).default("unstated"),
    casa_ratio_pct: pct,
    casa_basis: z.enum(CASA_BASES).default("unstated"),
    capital_adequacy_pct: pct,
    advances_growth_yoy_pct: growthPct,
    deposits_growth_yoy_pct: growthPct,
    source_url: z.string(),
    notes: z.string().default(""),
  })
  .strict()
  .superRefine((e, ctx) => {
    if (!hasAnyMetric(e)) return; // placeholder, waiting to be filled
    if (!e.period.trim())
      ctx.addIssue({
        code: "custom",
        path: ["period"],
        message: "period is required",
      });
    if (!isoDate.safeParse(e.period_end).success) {
      ctx.addIssue({
        code: "custom",
        path: ["period_end"],
        message: "period_end must be a valid YYYY-MM-DD date",
      });
    }
    if (!/^https?:\/\/\S+$/.test(e.source_url.trim())) {
      ctx.addIssue({
        code: "custom",
        path: ["source_url"],
        message:
          "every non-null metric needs a source_url (http/https link to the filing)",
      });
    }
  });

export type BankMetricsEntry = z.infer<typeof entrySchema>;

export function hasAnyMetric(
  e: Record<BankMetricField, number | null>,
): boolean {
  return BANK_METRIC_FIELDS.some((f) => e[f] !== null);
}

export class BankMetricsValidationError extends Error {
  readonly name = "BankMetricsValidationError";
  constructor(readonly problems: string[]) {
    super(`Bank metrics file is invalid:\n  - ${problems.join("\n  - ")}`);
  }
}

/**
 * Validate the whole file. Throws one error listing every problem.
 * Returns entries ready to import (placeholders with all-null metrics are
 * returned separately so the caller can report them).
 */
export function parseBankMetrics(json: unknown): {
  entries: BankMetricsEntry[];
  placeholders: BankMetricsEntry[];
} {
  const parsed = z.array(entrySchema).safeParse(json);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((i) => {
      const [idx, ...rest] = i.path;
      const entry =
        Array.isArray(json) && typeof idx === "number"
          ? (json[idx] as { ticker?: unknown })
          : undefined;
      const who = entry?.ticker
        ? `${String(entry.ticker)} (entry ${String(idx)})`
        : `entry ${String(idx ?? "?")}`;
      return `${who}${rest.length ? ` ${rest.join(".")}` : ""}: ${i.message}`;
    });
    throw new BankMetricsValidationError(problems);
  }
  const seen = new Set<string>();
  const dupes: string[] = [];
  for (const e of parsed.data.filter(hasAnyMetric)) {
    const key = `${e.ticker} ${e.period}`;
    if (seen.has(key)) dupes.push(`duplicate entry for ${key}`);
    seen.add(key);
  }
  if (dupes.length) throw new BankMetricsValidationError(dupes);
  return {
    entries: parsed.data.filter(hasAnyMetric),
    placeholders: parsed.data.filter((e) => !hasAnyMetric(e)),
  };
}

/** Bank metrics older than this (period end → pack date) get a "stale" note. */
export const BANK_METRICS_STALE_MONTHS = 6;

export function isBankMetricsStale(periodEnd: string, asOf: string): boolean {
  const limit = new Date(`${periodEnd}T00:00:00Z`);
  limit.setUTCMonth(limit.getUTCMonth() + BANK_METRICS_STALE_MONTHS);
  return new Date(`${asOf}T00:00:00Z`) > limit;
}
