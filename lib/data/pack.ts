import type { AdminClient } from "@/lib/db/server";
import type { Database } from "@/lib/db/types";
import { TickerNotFoundError } from "./errors";
import type { SnapshotMetricField } from "./ingest";
import { normalizeTicker } from "./ticker";
import { istDate } from "./yahoo";

type StockRow = Database["public"]["Tables"]["stocks"]["Row"];
type SnapshotRow = Database["public"]["Tables"]["snapshots"]["Row"];
type NewsRow = Database["public"]["Tables"]["news"]["Row"];

export type FactUnit = "INR" | "%" | "x" | "ratio" | "days";

export type Fact = {
  id: string; // "F5" — fixed per metric, see FACT_DEFS
  label: string; // "P/E ratio"
  /** Raw number. For unit "%" this is a DECIMAL (0.18 = 18%); `display` shows 18.0%. */
  value: number;
  unit: FactUnit;
  display: string; // "42.3x" / "18.0%" / "₹1,82,340 Cr"
  source: "yahoo" | "computed";
  asOf: string;
};

export type NewsItem = {
  id: string;
  headline: string;
  source: string;
  date: string;
  url: string;
};

export type DataPack = {
  ticker: string;
  name: string;
  sector: string | null;
  asOf: string; // snapshot date
  facts: Fact[]; // present facts only, in FACT_DEFS order
  news: NewsItem[]; // N1..Nn, newest first, max 15
  missing: string[]; // labels of facts that were null
};

type Format = "price" | "crore" | "pct" | "signedPct" | "x1" | "x2" | "ratio";

type FactDef = {
  id: string;
  field: SnapshotMetricField;
  label: string;
  unit: FactUnit;
  format: Format;
  source: Fact["source"];
  group:
    | "Price"
    | "Valuation"
    | "Quality"
    | "Balance sheet"
    | "Growth"
    | "Technical";
};

/**
 * The fixed fact catalogue, grouped Price → Valuation → Quality → Balance
 * sheet → Growth → Technical. IDs never change and are never reused: a metric
 * keeps its ID for every stock even when others are missing (F7 is always
 * P/E). Missing facts leave a gap in the numbering and are listed in
 * `missing`. Append new metrics at the end with the next free ID.
 */
export const FACT_DEFS: readonly FactDef[] = [
  // Price
  {
    id: "F1",
    field: "price",
    label: "Price",
    unit: "INR",
    format: "price",
    source: "yahoo",
    group: "Price",
  },
  {
    id: "F2",
    field: "prev_close",
    label: "Previous close",
    unit: "INR",
    format: "price",
    source: "yahoo",
    group: "Price",
  },
  {
    id: "F3",
    field: "day_change_pct",
    label: "Day change",
    unit: "%",
    format: "signedPct",
    source: "computed",
    group: "Price",
  },
  {
    id: "F4",
    field: "week52_high",
    label: "52-week high",
    unit: "INR",
    format: "price",
    source: "yahoo",
    group: "Price",
  },
  {
    id: "F5",
    field: "week52_low",
    label: "52-week low",
    unit: "INR",
    format: "price",
    source: "yahoo",
    group: "Price",
  },
  {
    id: "F6",
    field: "market_cap",
    label: "Market cap",
    unit: "INR",
    format: "crore",
    source: "yahoo",
    group: "Price",
  },
  // Valuation
  {
    id: "F7",
    field: "pe",
    label: "P/E ratio (trailing)",
    unit: "x",
    format: "x1",
    source: "yahoo",
    group: "Valuation",
  },
  {
    id: "F8",
    field: "pb",
    label: "P/B ratio",
    unit: "x",
    format: "x1",
    source: "yahoo",
    group: "Valuation",
  },
  {
    id: "F9",
    field: "ev_ebitda",
    label: "EV/EBITDA",
    unit: "x",
    format: "x1",
    source: "yahoo",
    group: "Valuation",
  },
  {
    id: "F10",
    field: "dividend_yield",
    label: "Dividend yield",
    unit: "%",
    format: "pct",
    source: "yahoo",
    group: "Valuation",
  },
  // Quality
  {
    id: "F11",
    field: "roe",
    label: "Return on equity (ROE)",
    unit: "%",
    format: "pct",
    source: "yahoo",
    group: "Quality",
  },
  {
    id: "F12",
    field: "roce",
    label: "Return on capital employed (ROCE)",
    unit: "%",
    format: "pct",
    source: "yahoo",
    group: "Quality",
  },
  {
    id: "F13",
    field: "operating_margin",
    label: "Operating margin",
    unit: "%",
    format: "pct",
    source: "yahoo",
    group: "Quality",
  },
  {
    id: "F14",
    field: "net_margin",
    label: "Net profit margin",
    unit: "%",
    format: "pct",
    source: "yahoo",
    group: "Quality",
  },
  // Balance sheet
  {
    id: "F15",
    field: "debt_to_equity",
    label: "Debt to equity",
    unit: "x",
    format: "x2",
    source: "yahoo",
    group: "Balance sheet",
  },
  {
    id: "F16",
    field: "current_ratio",
    label: "Current ratio",
    unit: "ratio",
    format: "ratio",
    source: "yahoo",
    group: "Balance sheet",
  },
  // Growth
  {
    id: "F17",
    field: "revenue_growth_yoy",
    label: "Revenue growth (YoY, latest quarter)",
    unit: "%",
    format: "signedPct",
    source: "yahoo",
    group: "Growth",
  },
  {
    id: "F18",
    field: "earnings_growth_yoy",
    label: "Earnings growth (YoY, latest quarter)",
    unit: "%",
    format: "signedPct",
    source: "yahoo",
    group: "Growth",
  },
  // Technical
  {
    id: "F19",
    field: "return_1m",
    label: "1-month return",
    unit: "%",
    format: "signedPct",
    source: "computed",
    group: "Technical",
  },
  {
    id: "F20",
    field: "return_6m",
    label: "6-month return",
    unit: "%",
    format: "signedPct",
    source: "computed",
    group: "Technical",
  },
  {
    id: "F21",
    field: "return_1y",
    label: "1-year return",
    unit: "%",
    format: "signedPct",
    source: "computed",
    group: "Technical",
  },
  {
    id: "F22",
    field: "dma_50",
    label: "50-day moving average",
    unit: "INR",
    format: "price",
    source: "computed",
    group: "Technical",
  },
  {
    id: "F23",
    field: "dma_200",
    label: "200-day moving average",
    unit: "INR",
    format: "price",
    source: "computed",
    group: "Technical",
  },
  {
    id: "F24",
    field: "volatility_1y",
    label: "Volatility (1Y, annualised)",
    unit: "%",
    format: "pct",
    source: "computed",
    group: "Technical",
  },
  {
    id: "F25",
    field: "max_drawdown_1y",
    label: "Max drawdown (1Y)",
    unit: "%",
    format: "pct",
    source: "computed",
    group: "Technical",
  },
  {
    id: "F26",
    field: "pos_in_52w_range",
    label: "Position in 52-week range (0 = low, 1 = high)",
    unit: "ratio",
    format: "ratio",
    source: "computed",
    group: "Technical",
  },
];

export const MAX_PACK_NEWS = 15;

// ---------------------------------------------------------------- formatting

const inr = (v: number, digits: number) =>
  v.toLocaleString("en-IN", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });

/** ₹ crore with Indian digit grouping: 1.8234e12 → "₹1,82,340 Cr". */
export function formatCrore(rupees: number): string {
  const cr = rupees / 1e7;
  return `₹${inr(cr, Math.abs(cr) >= 100 ? 0 : 2)} Cr`;
}

export function formatValue(v: number, format: Format): string {
  switch (format) {
    case "price":
      return `₹${inr(v, 2)}`;
    case "crore":
      return formatCrore(v);
    case "pct":
      return `${(v * 100).toFixed(1)}%`;
    case "signedPct":
      return `${v > 0 ? "+" : ""}${(v * 100).toFixed(1)}%`;
    case "x1":
      return `${v.toFixed(1)}x`;
    case "x2":
      return `${v.toFixed(2)}x`;
    case "ratio":
      return v.toFixed(2);
  }
}

// ---------------------------------------------------------------- assembly

/** Pure: build the pack from DB rows. */
export function assembleDataPack(
  stock: Pick<StockRow, "ticker" | "name" | "sector">,
  snapshot: Pick<SnapshotRow, "as_of" | SnapshotMetricField>,
  news: Pick<NewsRow, "headline" | "source" | "url" | "published_at">[],
): DataPack {
  const facts: Fact[] = [];
  const missing: string[] = [];
  for (const def of FACT_DEFS) {
    const value = snapshot[def.field];
    if (value === null || !Number.isFinite(value)) {
      missing.push(def.label);
      continue;
    }
    facts.push({
      id: def.id,
      label: def.label,
      value,
      unit: def.unit,
      display: formatValue(value, def.format),
      source: def.source,
      asOf: snapshot.as_of,
    });
  }

  const newsItems: NewsItem[] = [...news]
    .sort((a, b) => Date.parse(b.published_at) - Date.parse(a.published_at))
    .slice(0, MAX_PACK_NEWS)
    .map((n, i) => ({
      id: `N${i + 1}`,
      headline: n.headline,
      source: n.source,
      date: istDate(new Date(n.published_at)),
      url: n.url,
    }));

  return {
    ticker: stock.ticker,
    name: stock.name,
    sector: stock.sector,
    asOf: snapshot.as_of,
    facts,
    news: newsItems,
    missing,
  };
}

/** Read the latest snapshot + news from the DB (never calls external APIs). */
export async function buildDataPack(
  input: string,
  db: AdminClient,
): Promise<DataPack> {
  const ticker = normalizeTicker(input);
  const [stock, snapshot, news] = await Promise.all([
    db
      .from("stocks")
      .select("ticker, name, sector")
      .eq("ticker", ticker)
      .maybeSingle(),
    db
      .from("snapshots")
      .select("*")
      .eq("ticker", ticker)
      .order("as_of", { ascending: false })
      .limit(1)
      .maybeSingle(),
    db
      .from("news")
      .select("headline, source, url, published_at")
      .eq("ticker", ticker)
      .order("published_at", { ascending: false })
      .limit(MAX_PACK_NEWS),
  ]);
  for (const r of [stock, snapshot, news])
    if (r.error) throw new Error(`db: ${r.error.message}`);
  if (!stock.data || !snapshot.data)
    throw new TickerNotFoundError(ticker, "db");
  return assembleDataPack(stock.data, snapshot.data, news.data ?? []);
}

/** Compact plain text for LLM prompts. Every line carries its citation ID. */
export function toPromptText(pack: DataPack): string {
  const lines = [
    `STOCK: ${pack.name} (${pack.ticker})`,
    `SECTOR: ${pack.sector ?? "unknown"}`,
    `DATA AS OF: ${pack.asOf}`,
    "",
    "FACTS",
    ...pack.facts.map(
      (f) => `[${f.id}] ${f.label}: ${f.display} (${f.source}, ${f.asOf})`,
    ),
    "",
    "NEWS",
    ...(pack.news.length
      ? pack.news.map(
          (n) => `[${n.id}] ${n.date} · ${n.source} · ${n.headline}`,
        )
      : ["(no recent news)"]),
    "",
    `MISSING (no data, do not guess): ${pack.missing.length ? pack.missing.join("; ") : "none"}`,
  ];
  return lines.join("\n");
}
