import { describe, expect, it } from "vitest";
import {
  computeAnnualMetrics,
  fiscalYearLabel,
  type AnnualStatement,
} from "./annual";

const fy = (
  periodEnd: string,
  p: Partial<AnnualStatement>,
): AnnualStatement => ({
  periodEnd,
  revenue: null,
  netIncome: null,
  ebit: null,
  totalAssets: null,
  currentLiabilities: null,
  ...p,
});

// INFY FY25 → FY26 (USD, from Yahoo): ratios are currency-free.
const infy = [
  fy("2022-03-31", {}), // empty early row is ignored
  fy("2025-03-31", { revenue: 19277, netIncome: 3158 }),
  fy("2026-03-31", {
    revenue: 20158,
    netIncome: 3313,
    ebit: 4553,
    totalAssets: 16446,
    currentLiabilities: 5516,
  }),
];

describe("computeAnnualMetrics", () => {
  it("computes ROCE and annual growth for the latest fiscal year", () => {
    const { metrics, flags } = computeAnnualMetrics(infy, {
      isFinancial: false,
    });
    expect(metrics.fiscal_year).toBe("FY26");
    expect(metrics.roce).toBeCloseTo(4553 / (16446 - 5516), 12);
    expect(metrics.revenue_growth_annual).toBeCloseTo(20158 / 19277 - 1, 12);
    expect(metrics.earnings_growth_annual).toBeCloseTo(
      (3313 - 3158) / 3158,
      12,
    );
    expect(flags).toEqual([]);
  });

  it("skips ROCE for financial companies", () => {
    expect(
      computeAnnualMetrics(infy, { isFinancial: true }).metrics.roce,
    ).toBeNull();
  });

  it("flags a loss in the base year instead of a meaningless %", () => {
    const rows = [
      fy("2025-03-31", { revenue: 1000, netIncome: -50 }),
      fy("2026-03-31", { revenue: 1100, netIncome: 80 }),
    ];
    const { metrics, flags } = computeAnnualMetrics(rows, {
      isFinancial: false,
    });
    expect(metrics.earnings_growth_annual).toBeNull();
    expect(metrics.revenue_growth_annual).toBeCloseTo(0.1, 12);
    expect(flags).toEqual([
      {
        field: "earnings_growth_annual",
        value: null,
        reason: "base_year_loss",
      },
    ]);
  });

  it("flags a near-zero base year", () => {
    const rows = [
      fy("2025-03-31", { revenue: 1000, netIncome: 2 }), // 0.2% of revenue
      fy("2026-03-31", { revenue: 1000, netIncome: 60 }),
    ];
    const { metrics, flags } = computeAnnualMetrics(rows, {
      isFinancial: false,
    });
    expect(metrics.earnings_growth_annual).toBeNull();
    expect(flags[0]?.reason).toBe("base_near_zero");
  });

  it("handles a fall from profit into loss", () => {
    const rows = [
      fy("2025-03-31", { revenue: 1000, netIncome: 100 }),
      fy("2026-03-31", { revenue: 900, netIncome: -50 }),
    ];
    expect(
      computeAnnualMetrics(rows, { isFinancial: false }).metrics
        .earnings_growth_annual,
    ).toBeCloseTo(-1.5, 12);
  });

  it("needs two consecutive years for growth and positive capital for ROCE", () => {
    const gap = [
      fy("2023-03-31", { revenue: 100, netIncome: 10 }),
      fy("2026-03-31", {
        revenue: 200,
        netIncome: 20,
        ebit: 5,
        totalAssets: 10,
        currentLiabilities: 12,
      }),
    ];
    const { metrics } = computeAnnualMetrics(gap, { isFinancial: false });
    expect(metrics.revenue_growth_annual).toBeNull();
    expect(metrics.roce).toBeNull();
    expect(
      computeAnnualMetrics([], { isFinancial: false }).metrics.fiscal_year,
    ).toBeNull();
  });

  it("labels fiscal years by their end year", () => {
    expect(fiscalYearLabel("2026-03-31")).toBe("FY26");
    expect(fiscalYearLabel("2025-12-31")).toBe("FY25");
  });
});
