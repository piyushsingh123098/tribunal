import { describe, expect, it } from "vitest";
import type { SnapshotMetrics } from "./ingest";
import {
  assembleDataPack,
  FACT_DEFS,
  formatCrore,
  formatValue,
  toPromptText,
} from "./pack";

const metrics: SnapshotMetrics = {
  price: 109.02,
  prev_close: 110.6,
  day_change_pct: -0.014286,
  week52_high: 160.27,
  week52_low: 99.5,
  market_cap: 96_898_154_496,
  pe: 18.562,
  pb: 6.659,
  ev_ebitda: 11.915,
  dividend_yield: 0.0362,
  roe: 0.38613,
  roce: null,
  operating_margin: 0.83988,
  net_margin: 0.66585,
  debt_to_equity: 0.00599,
  current_ratio: 1.938,
  revenue_growth_yoy: 0.107,
  earnings_growth_yoy: 0.122,
  return_1m: 0.0312,
  return_6m: -0.0841,
  return_1y: -0.2229,
  dma_50: 108.8934,
  dma_200: 119.2384,
  volatility_1y: 0.3121,
  max_drawdown_1y: -0.3792,
  pos_in_52w_range: 0.1557,
};

const pack = assembleDataPack(
  {
    ticker: "IEX.NS",
    name: "Indian Energy Exchange Limited",
    sector: "Financial Services",
  },
  { as_of: "2026-12-14", ...metrics },
  [
    {
      headline: "IEX volumes rise 12% in November",
      source: "Moneycontrol",
      url: "https://x/1",
      published_at: "2026-12-10T06:30:00Z",
    },
    {
      headline: "IEX shares fall after CERC order",
      source: "Business Standard",
      url: "https://x/2",
      published_at: "2026-12-11T04:15:00Z",
    },
  ],
);

describe("formatting", () => {
  it("uses Indian digit grouping for crore", () => {
    expect(formatCrore(1_823_400_000_000)).toBe("₹1,82,340 Cr");
    expect(formatCrore(96_898_154_496)).toBe("₹9,690 Cr");
    expect(formatCrore(523_000_000)).toBe("₹52.30 Cr");
  });
  it("formats each unit", () => {
    expect(formatValue(1281.4, "price")).toBe("₹1,281.40");
    expect(formatValue(123456.7, "price")).toBe("₹1,23,456.70");
    expect(formatValue(0.18, "pct")).toBe("18.0%");
    expect(formatValue(0.107, "signedPct")).toBe("+10.7%");
    expect(formatValue(-0.2229, "signedPct")).toBe("-22.3%");
    expect(formatValue(42.31, "x1")).toBe("42.3x");
    expect(formatValue(0.00599, "x2")).toBe("0.01x");
    expect(formatValue(1.938, "ratio")).toBe("1.94");
  });
});

describe("assembleDataPack", () => {
  it("keeps fixed IDs and lists missing facts", () => {
    expect(pack.facts.find((f) => f.label.startsWith("P/E"))?.id).toBe("F7");
    expect(pack.facts.map((f) => f.id)).not.toContain("F12");
    expect(pack.facts.find((f) => f.id === "F13")?.label).toBe(
      "Operating margin",
    );
    expect(pack.missing).toEqual(["Return on capital employed (ROCE)"]);
    expect(pack.facts).toHaveLength(FACT_DEFS.length - 1);
  });

  it("keeps ID order stable regardless of which facts exist", () => {
    const sparse = assembleDataPack(
      { ticker: "X.NS", name: "X", sector: null },
      { as_of: "2026-12-14", ...metrics, price: null, pe: null },
      [],
    );
    expect(sparse.facts[0]?.id).toBe("F2");
    expect(sparse.facts.find((f) => f.id === "F8")?.label).toBe("P/B ratio");
    expect(sparse.missing.slice(0, 2)).toEqual([
      "Price",
      "P/E ratio (trailing)",
    ]);
  });

  it("numbers news newest first", () => {
    expect(pack.news.map((n) => [n.id, n.source])).toEqual([
      ["N1", "Business Standard"],
      ["N2", "Moneycontrol"],
    ]);
  });

  it("IDs are unique and sequential in the catalogue", () => {
    expect(FACT_DEFS.map((d) => d.id)).toEqual(
      FACT_DEFS.map((_, i) => `F${i + 1}`),
    );
  });
});

describe("toPromptText", () => {
  it("matches the snapshot", () => {
    expect(toPromptText(pack)).toMatchSnapshot();
  });
});
