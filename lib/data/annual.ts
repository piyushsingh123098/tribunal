import type { QualityFlag } from "./bounds";

/**
 * Annual figures from Yahoo's fundamentalsTimeSeries (type "annual").
 * Currency may differ from INR (INFY reports in USD); every output here is
 * a ratio, so the currency cancels out.
 */
export type AnnualStatement = {
  periodEnd: string; // YYYY-MM-DD, fiscal year end
  revenue: number | null;
  netIncome: number | null;
  ebit: number | null;
  totalAssets: number | null;
  currentLiabilities: number | null;
};

export type AnnualMetrics = {
  roce: number | null;
  revenue_growth_annual: number | null;
  earnings_growth_annual: number | null;
  fiscal_year: string | null;
};

/** Prior-year profit below this share of prior-year revenue is "near zero". */
const NEAR_ZERO_SHARE_OF_REVENUE = 0.005;

/** "2026-03-31" → "FY26" (Indian fiscal years end in March; label = end year). */
export function fiscalYearLabel(periodEnd: string): string {
  return `FY${periodEnd.slice(2, 4)}`;
}

const hasCore = (s: AnnualStatement) =>
  s.revenue !== null || s.netIncome !== null;

export function computeAnnualMetrics(
  statements: AnnualStatement[],
  { isFinancial }: { isFinancial: boolean },
): { metrics: AnnualMetrics; flags: QualityFlag[] } {
  const flags: QualityFlag[] = [];
  const rows = statements
    .filter(hasCore)
    .sort((a, b) => a.periodEnd.localeCompare(b.periodEnd));
  const cur = rows.at(-1);
  const prev = rows.at(-2);
  const empty: AnnualMetrics = {
    roce: null,
    revenue_growth_annual: null,
    earnings_growth_annual: null,
    fiscal_year: null,
  };
  if (!cur) return { metrics: empty, flags };

  // ROCE = EBIT / (total assets - current liabilities). Not meaningful for lenders.
  let roce: number | null = null;
  if (
    !isFinancial &&
    cur.ebit !== null &&
    cur.totalAssets !== null &&
    cur.currentLiabilities !== null
  ) {
    const capitalEmployed = cur.totalAssets - cur.currentLiabilities;
    if (capitalEmployed > 0) roce = cur.ebit / capitalEmployed;
  }

  // Only compare consecutive fiscal years (11-13 months apart).
  const consecutive =
    prev !== undefined &&
    Math.abs(monthsBetween(prev.periodEnd, cur.periodEnd) - 12) <= 1;

  let revenueGrowth: number | null = null;
  let earningsGrowth: number | null = null;
  if (consecutive && prev) {
    if (cur.revenue !== null && prev.revenue !== null && prev.revenue > 0) {
      revenueGrowth = (cur.revenue - prev.revenue) / prev.revenue;
    }
    if (cur.netIncome !== null && prev.netIncome !== null) {
      const nearZero =
        prev.revenue !== null && prev.revenue > 0
          ? Math.abs(prev.netIncome) < NEAR_ZERO_SHARE_OF_REVENUE * prev.revenue
          : prev.netIncome === 0;
      if (prev.netIncome < 0) {
        flags.push({
          field: "earnings_growth_annual",
          value: null,
          reason: "base_year_loss",
        });
      } else if (nearZero) {
        flags.push({
          field: "earnings_growth_annual",
          value: null,
          reason: "base_near_zero",
        });
      } else {
        earningsGrowth =
          (cur.netIncome - prev.netIncome) / Math.abs(prev.netIncome);
      }
    }
  }

  return {
    metrics: {
      roce,
      revenue_growth_annual: revenueGrowth,
      earnings_growth_annual: earningsGrowth,
      fiscal_year: fiscalYearLabel(cur.periodEnd),
    },
    flags,
  };
}

function monthsBetween(a: string, b: string): number {
  const [ya, ma] = [Number(a.slice(0, 4)), Number(a.slice(5, 7))];
  const [yb, mb] = [Number(b.slice(0, 4)), Number(b.slice(5, 7))];
  return (yb - ya) * 12 + (mb - ma);
}
