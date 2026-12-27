import type { AdminClient } from "@/lib/db/server";
import type { Database } from "@/lib/db/types";
import { isBankMetricsStale, type BankMetricField } from "./banks";
import type { QualityFlag, QualityReason } from "./bounds";
import { irrelevanceReason } from "./news-filter";
import { TickerNotFoundError } from "./errors";
import {
  NOT_APPLICABLE_FOR_FINANCIALS,
  type SnapshotMetricField,
} from "./ingest";
import { readTradingDay } from "./prices";
import { normalizeTicker, symbolOf } from "./ticker";
import { istDate } from "./yahoo";

type StockRow = Database["public"]["Tables"]["stocks"]["Row"];
type SnapshotRow = Database["public"]["Tables"]["snapshots"]["Row"];
type NewsRow = Database["public"]["Tables"]["news"]["Row"];
type BankRow = Database["public"]["Tables"]["bank_metrics"]["Row"];

export type FactUnit = "INR" | "%" | "x" | "ratio" | "days";
export type FactSource = "yahoo" | "computed" | "company filing";

export type Fact = {
  id: string; // "F5" — fixed per metric, see FACT_DEFS
  label: string; // "P/E ratio"
  /** Raw number. For unit "%" this is a DECIMAL (0.18 = 18%); `display` shows 18.0%. */
  value: number;
  unit: FactUnit;
  display: string; // "42.3x" / "18.0%" / "₹1,82,340 Cr"
  source: FactSource;
  asOf: string; // snapshot date, fiscal year ("FY26") or filing period ("Q2 FY27")
};

export type NewsItem = {
  id: string;
  headline: string;
  source: string;
  /** How many outlets carried the same story (near-duplicates collapsed). */
  sourcesCount: number;
  date: string;
  url: string;
};

export type DataPack = {
  ticker: string;
  name: string;
  sector: string | null;
  industry: string | null;
  asOf: string; // snapshot date
  notes: string[]; // context the agents must read first
  facts: Fact[]; // present facts only, in FACT_DEFS order
  news: NewsItem[]; // N1..Nn, newest first, max 15
  missing: string[]; // labels of facts that are null or were rejected (with reason)
  /** Said on the page and in the report's limitations when there is little to go on. */
  limited?: string;
};

type Format =
  | "price"
  | "crore"
  | "pct"
  | "signedPct"
  | "x1"
  | "x2"
  | "ratio"
  | "pct2"
  | "signedPct2";

type Group =
  | "Price"
  | "Valuation"
  | "Quality"
  | "Balance sheet"
  | "Banking"
  | "Growth"
  | "Technical";

type LabelCtx = { fiscalYear: string | null; bank: PackBank | null };

const BASIS_TEXT: Record<string, string> = {
  interest_earning_assets: "interest-earning assets",
  total_assets: "total assets",
  average: "quarterly average",
  period_end: "period-end",
  unstated: "basis not stated",
};

/** "NIM" + "total_assets" → "NIM (total assets)"; plain label with no filing data. */
const basisLabel = (label: string, basis: string | undefined) =>
  basis ? `${label} (${BASIS_TEXT[basis] ?? basis})` : label;

type FactDef = {
  id: string;
  label: string | ((ctx: LabelCtx) => string);
  unit: FactUnit;
  format: Format;
  source: FactSource;
  group: Group;
} & (
  | { from: "snapshot"; field: SnapshotMetricField; asOf?: "fiscal_year" }
  | { from: "bank"; field: BankMetricField }
  // Worked out from another metric; left out, not "missing", when it can't be.
  | { from: "derived"; derive: (s: PackSnapshot) => number | null }
);

const prevFy = (fy: string) =>
  `FY${String(Number(fy.slice(2)) - 1).padStart(2, "0")}`;

/**
 * The fixed fact catalogue, in display order: Price → Valuation → Quality →
 * Balance sheet → Banking → Growth → Technical. IDs never change and are never
 * reused: a metric keeps its ID for every stock (F7 is always P/E). New
 * metrics take the next free ID (F27, F28, ...) and are placed in their group,
 * so IDs are not sequential in display order. Absent facts leave gaps.
 */
export const FACT_DEFS: readonly FactDef[] = [
  // Price
  {
    id: "F1",
    from: "snapshot",
    field: "price",
    label: "Price",
    unit: "INR",
    format: "price",
    source: "yahoo",
    group: "Price",
  },
  {
    id: "F2",
    from: "snapshot",
    field: "prev_close",
    label: "Previous close",
    unit: "INR",
    format: "price",
    source: "yahoo",
    group: "Price",
  },
  {
    id: "F3",
    from: "snapshot",
    field: "day_change_pct",
    label: "Day change",
    unit: "%",
    format: "signedPct",
    source: "computed",
    group: "Price",
  },
  {
    id: "F4",
    from: "snapshot",
    field: "week52_high",
    label: "52-week high",
    unit: "INR",
    format: "price",
    source: "yahoo",
    group: "Price",
  },
  {
    id: "F5",
    from: "snapshot",
    field: "week52_low",
    label: "52-week low",
    unit: "INR",
    format: "price",
    source: "yahoo",
    group: "Price",
  },
  {
    id: "F6",
    from: "snapshot",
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
    from: "snapshot",
    field: "pe",
    label: "P/E ratio (trailing)",
    unit: "x",
    format: "x1",
    source: "yahoo",
    group: "Valuation",
  },
  {
    id: "F36",
    from: "derived",
    derive: ({ pe }) => (pe !== null && pe > 0 ? 1 / pe : null),
    label: "Earnings yield (1/P/E)",
    unit: "%",
    format: "pct",
    source: "computed",
    group: "Valuation",
  },
  {
    id: "F8",
    from: "snapshot",
    field: "pb",
    label: "P/B ratio",
    unit: "x",
    format: "x1",
    source: "yahoo",
    group: "Valuation",
  },
  {
    id: "F9",
    from: "snapshot",
    field: "ev_ebitda",
    label: "EV/EBITDA",
    unit: "x",
    format: "x1",
    source: "yahoo",
    group: "Valuation",
  },
  {
    id: "F10",
    from: "snapshot",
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
    from: "snapshot",
    field: "roe",
    label: "Return on equity (ROE)",
    unit: "%",
    format: "pct",
    source: "yahoo",
    group: "Quality",
  },
  {
    id: "F12",
    from: "snapshot",
    field: "roce",
    asOf: "fiscal_year",
    label: ({ fiscalYear }) =>
      fiscalYear ? `ROCE (${fiscalYear})` : "Return on capital employed (ROCE)",
    unit: "%",
    format: "pct",
    source: "computed",
    group: "Quality",
  },
  {
    id: "F13",
    from: "snapshot",
    field: "operating_margin",
    label: "Operating margin",
    unit: "%",
    format: "pct",
    source: "yahoo",
    group: "Quality",
  },
  {
    id: "F14",
    from: "snapshot",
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
    from: "snapshot",
    field: "debt_to_equity",
    label: "Debt to equity",
    unit: "x",
    format: "x2",
    source: "yahoo",
    group: "Balance sheet",
  },
  {
    id: "F16",
    from: "snapshot",
    field: "current_ratio",
    label: "Current ratio",
    unit: "ratio",
    format: "ratio",
    source: "yahoo",
    group: "Balance sheet",
  },
  // Banking (financial companies only; curated from company filings)
  {
    id: "F27",
    from: "bank",
    field: "gross_npa_pct",
    label: "Gross NPA",
    unit: "%",
    format: "pct2",
    source: "company filing",
    group: "Banking",
  },
  {
    id: "F28",
    from: "bank",
    field: "net_npa_pct",
    label: "Net NPA",
    unit: "%",
    format: "pct2",
    source: "company filing",
    group: "Banking",
  },
  {
    id: "F29",
    from: "bank",
    field: "nim_pct",
    label: ({ bank }) => basisLabel("NIM", bank?.nim_basis),
    unit: "%",
    format: "pct2",
    source: "company filing",
    group: "Banking",
  },
  {
    id: "F30",
    from: "bank",
    field: "casa_ratio_pct",
    label: ({ bank }) => basisLabel("CASA ratio", bank?.casa_basis),
    unit: "%",
    format: "pct2",
    source: "company filing",
    group: "Banking",
  },
  {
    id: "F31",
    from: "bank",
    field: "capital_adequacy_pct",
    label: "Capital adequacy ratio",
    unit: "%",
    format: "pct2",
    source: "company filing",
    group: "Banking",
  },
  {
    id: "F32",
    from: "bank",
    field: "advances_growth_yoy_pct",
    label: "Advances growth (YoY)",
    unit: "%",
    format: "signedPct2",
    source: "company filing",
    group: "Banking",
  },
  {
    id: "F33",
    from: "bank",
    field: "deposits_growth_yoy_pct",
    label: "Deposits growth (YoY)",
    unit: "%",
    format: "signedPct2",
    source: "company filing",
    group: "Banking",
  },
  // Growth
  {
    id: "F17",
    from: "snapshot",
    field: "revenue_growth_yoy",
    label: "Revenue growth (latest quarter, YoY)",
    unit: "%",
    format: "signedPct",
    source: "yahoo",
    group: "Growth",
  },
  {
    id: "F18",
    from: "snapshot",
    field: "earnings_growth_yoy",
    label: "Earnings growth (latest quarter, YoY)",
    unit: "%",
    format: "signedPct",
    source: "yahoo",
    group: "Growth",
  },
  {
    id: "F34",
    from: "snapshot",
    field: "revenue_growth_annual",
    asOf: "fiscal_year",
    label: ({ fiscalYear }) =>
      fiscalYear
        ? `Revenue growth (${fiscalYear} vs ${prevFy(fiscalYear)})`
        : "Revenue growth (latest fiscal year)",
    unit: "%",
    format: "signedPct",
    source: "computed",
    group: "Growth",
  },
  {
    id: "F35",
    from: "snapshot",
    field: "earnings_growth_annual",
    asOf: "fiscal_year",
    label: ({ fiscalYear }) =>
      fiscalYear
        ? `Earnings growth (${fiscalYear} vs ${prevFy(fiscalYear)})`
        : "Earnings growth (latest fiscal year)",
    unit: "%",
    format: "signedPct",
    source: "computed",
    group: "Growth",
  },
  // Technical
  {
    id: "F19",
    from: "snapshot",
    field: "return_1m",
    label: "1-month return",
    unit: "%",
    format: "signedPct",
    source: "computed",
    group: "Technical",
  },
  {
    id: "F20",
    from: "snapshot",
    field: "return_6m",
    label: "6-month return",
    unit: "%",
    format: "signedPct",
    source: "computed",
    group: "Technical",
  },
  {
    id: "F21",
    from: "snapshot",
    field: "return_1y",
    label: "1-year return",
    unit: "%",
    format: "signedPct",
    source: "computed",
    group: "Technical",
  },
  {
    id: "F22",
    from: "snapshot",
    field: "dma_50",
    label: "50-day moving average",
    unit: "INR",
    format: "price",
    source: "computed",
    group: "Technical",
  },
  {
    id: "F23",
    from: "snapshot",
    field: "dma_200",
    label: "200-day moving average",
    unit: "INR",
    format: "price",
    source: "computed",
    group: "Technical",
  },
  {
    id: "F24",
    from: "snapshot",
    field: "volatility_1y",
    label: "Volatility (1Y, annualised)",
    unit: "%",
    format: "pct",
    source: "computed",
    group: "Technical",
  },
  {
    id: "F25",
    from: "snapshot",
    field: "max_drawdown_1y",
    label: "Max drawdown (1Y)",
    unit: "%",
    format: "pct",
    source: "computed",
    group: "Technical",
  },
  {
    id: "F26",
    from: "snapshot",
    field: "pos_in_52w_range",
    label: "Position in 52-week range (0 = low, 1 = high)",
    unit: "ratio",
    format: "ratio",
    source: "computed",
    group: "Technical",
  },
];

export const MAX_PACK_NEWS = 15;
/** Below either of these the page and the report warn that the data is thin. */
export const MIN_COVERAGE = 0.8;
export const MIN_PACK_NEWS = 3;
export const LIMITED_DATA =
  "Limited data for this stock: the verdict will be less reliable";

/** The warning, or undefined. Bank facts don't count: they are filled in by hand. */
export function limitedData(
  classified: ClassifiedFact[],
  headlines: number,
): string | undefined {
  const wanted = classified.filter(
    (c) => c.def.group !== "Banking" && c.status !== "not_applicable",
  );
  const found = wanted.filter((c) => c.status === "present").length;
  if (found >= MIN_COVERAGE * wanted.length && headlines >= MIN_PACK_NEWS)
    return undefined;
  return `${LIMITED_DATA}. ${found} of ${wanted.length} figures and ${headlines || "no"} recent ${headlines === 1 ? "headline" : "headlines"} were found.`;
}
/** Extra rows to load so headlines left out of the pack get replaced. */
const SPARE_NEWS = 45;

export const NOTE_BANK_METRICS_UNAVAILABLE =
  "Financial company: bank-specific metrics (NPA, NIM, CASA, capital adequacy) are unavailable. Treat balance-sheet analysis as limited.";
export const noteBankMetricsSourced = (period: string) =>
  `Bank metrics sourced from the company's quarterly filing (${period}).`;
export const noteBankFiling = (period: string, notes: string) =>
  `Filing notes (${period}): ${notes}`;
export const noteBankMetricsStale = (period: string) =>
  `Bank metrics are stale (${period}); newer results may be available.`;
/** Quarterly and full-year growth further apart than this (0.4 = 40 points) get a note. */
export const GROWTH_DIVERGENCE = 0.4;
export const noteGrowthDiverges = (
  what: "revenue" | "earnings",
  quarterly: number,
  annual: number,
) =>
  `Quarterly ${what} growth (${formatValue(quarterly, "signedPct")}) differs sharply from full-year growth (${formatValue(annual, "signedPct")}); the quarter may include one-off items or data errors. Don't rely on the quarterly figure alone.`;
/** Earnings and revenue growth for one period this far apart (decimals) suggest one-offs. */
export const ONE_OFF_GAP = 0.3;
export const noteOneOff = (period: string, revenue: number, earnings: number) =>
  `${period}: revenue ${formatValue(revenue, "signedPct")}, earnings ${formatValue(earnings, "signedPct")}. ${
    Math.abs(earnings) >= Math.abs(revenue)
      ? "Earnings moved far more than revenue"
      : "Revenue moved far more than earnings"
  }; the period may include one-off items (e.g. demergers, exceptional gains). Don't rely on this figure alone.`;
export const noteBasisDiffers = (metric: string) =>
  `${metric} figures aren't directly comparable between the covered banks: they use different or unstated bases.`;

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
  const sign = v > 0 ? "+" : "";
  switch (format) {
    case "price":
      return `₹${inr(v, 2)}`;
    case "crore":
      return formatCrore(v);
    case "pct":
      return `${(v * 100).toFixed(1)}%`;
    case "signedPct":
      return `${sign}${(v * 100).toFixed(1)}%`;
    case "pct2":
      return `${(v * 100).toFixed(2)}%`;
    case "signedPct2":
      return `${sign}${(v * 100).toFixed(2)}%`;
    case "x1":
      return `${v.toFixed(1)}x`;
    case "x2":
      return `${v.toFixed(2)}x`;
    case "ratio":
      return v.toFixed(2);
  }
}

// ---------------------------------------------------------------- classification

export type FactStatus =
  "present" | "missing" | "implausible" | "not_applicable";

export type ClassifiedFact = {
  def: FactDef;
  label: string;
  status: FactStatus;
  /** Why it is missing, when known (quality flag reason). */
  reason?: QualityReason;
  fact?: Fact;
};

type PackStock = Pick<
  StockRow,
  "ticker" | "name" | "sector" | "industry" | "is_financial"
>;
type PackSnapshot = Pick<
  SnapshotRow,
  "as_of" | "fiscal_year" | "quality_flags" | SnapshotMetricField
>;
type BankBasis = Pick<
  BankRow,
  "nim_pct" | "nim_basis" | "casa_ratio_pct" | "casa_basis"
>;
type PackBank = Pick<
  BankRow,
  "period" | "period_end" | "notes" | BankMetricField
> &
  BankBasis;

const REASON_TEXT: Record<QualityReason, string> = {
  out_of_range: "implausible source value, excluded",
  suspect_zero: "implausible source value, excluded",
  base_year_loss: "prior year was a loss; growth % not meaningful",
  base_near_zero: "prior-year earnings near zero; growth % not meaningful",
};

function parseFlags(raw: unknown): QualityFlag[] {
  return Array.isArray(raw) ? (raw as QualityFlag[]) : [];
}

/** Pure: status of every catalogue fact for one stock. Used by the pack and the coverage report. */
export function classifyFacts(
  stock: PackStock,
  snapshot: PackSnapshot,
  bank: PackBank | null,
): ClassifiedFact[] {
  const flags = parseFlags(snapshot.quality_flags);
  const ctx: LabelCtx = { fiscalYear: snapshot.fiscal_year, bank };
  return FACT_DEFS.map((def): ClassifiedFact => {
    const label = typeof def.label === "function" ? def.label(ctx) : def.label;
    if (def.from === "derived") {
      const value = def.derive(snapshot);
      if (value === null) return { def, label, status: "not_applicable" };
      const { id, unit, source, format } = def;
      const display = formatValue(value, format);
      const asOf = snapshot.as_of;
      return {
        def,
        label,
        status: "present",
        fact: { id, label, value, unit, display, source, asOf },
      };
    }
    const notApplicable =
      def.from === "bank"
        ? !stock.is_financial
        : stock.is_financial &&
          NOT_APPLICABLE_FOR_FINANCIALS.includes(def.field);
    if (notApplicable) return { def, label, status: "not_applicable" };

    const value =
      def.from === "bank"
        ? bank
          ? bank[def.field]
          : null
        : snapshot[def.field];
    if (value === null || !Number.isFinite(value)) {
      const flag = flags.find((f) => f.field === def.field);
      const implausible =
        flag?.reason === "out_of_range" || flag?.reason === "suspect_zero";
      return {
        def,
        label,
        status: implausible ? "implausible" : "missing",
        reason: flag?.reason,
      };
    }

    const isBank = def.from === "bank";
    const asOf = isBank
      ? bank!.period
      : def.asOf === "fiscal_year" && snapshot.fiscal_year
        ? snapshot.fiscal_year
        : snapshot.as_of;
    const v = isBank ? value / 100 : value; // filings store 1.33 for 1.33%
    return {
      def,
      label,
      status: "present",
      fact: {
        id: def.id,
        label,
        value: v,
        unit: def.unit,
        display: formatValue(v, def.format),
        source: def.source,
        asOf,
      },
    };
  });
}

// ---------------------------------------------------------------- assembly

/** Pure: build the pack from DB rows. */
export function assembleDataPack(
  stock: PackStock,
  snapshot: PackSnapshot,
  news: (Pick<NewsRow, "headline" | "source" | "url" | "published_at"> & {
    sources_count?: number;
  })[],
  bank: PackBank | null = null,
  /** Latest filing rows of the other banks, to spot differing bases. */
  peerBanks: BankBasis[] = [],
): DataPack {
  const classified = classifyFacts(stock, snapshot, bank);
  const facts = classified.flatMap((c) => (c.fact ? [c.fact] : []));
  const missing = classified
    .filter((c) => c.status === "missing" || c.status === "implausible")
    // With no curated bank data at all, the note explains the whole Banking gap.
    .filter((c) => !(c.def.group === "Banking" && !bank))
    .map((c) => (c.reason ? `${c.label} (${REASON_TEXT[c.reason]})` : c.label));

  const notes: string[] = [];
  if (stock.is_financial) {
    if (!bank) notes.push(NOTE_BANK_METRICS_UNAVAILABLE);
    else {
      notes.push(noteBankMetricsSourced(bank.period));
      const filingNotes = bank.notes.replace(/\s+/g, " ").trim();
      if (filingNotes) notes.push(noteBankFiling(bank.period, filingNotes));
      if (isBankMetricsStale(bank.period_end, snapshot.as_of))
        notes.push(noteBankMetricsStale(bank.period));
      const differs = (
        value: "nim_pct" | "casa_ratio_pct",
        basis: "nim_basis" | "casa_basis",
      ) =>
        bank[value] !== null &&
        peerBanks.some((p) => p[value] !== null && p[basis] !== bank[basis]);
      if (differs("nim_pct", "nim_basis")) notes.push(noteBasisDiffers("NIM"));
      if (differs("casa_ratio_pct", "casa_basis"))
        notes.push(noteBasisDiffers("CASA ratio"));
    }
  }

  for (const what of ["revenue", "earnings"] as const) {
    const quarterly = snapshot[`${what}_growth_yoy`];
    const annual = snapshot[`${what}_growth_annual`];
    if (
      quarterly !== null &&
      annual !== null &&
      Math.abs(quarterly - annual) > GROWTH_DIVERGENCE
    )
      notes.push(noteGrowthDiverges(what, quarterly, annual));
  }

  for (const [period, suffix] of [
    ["Latest quarter", "yoy"],
    [snapshot.fiscal_year ?? "Last full year", "annual"],
  ] as const) {
    const revenue = snapshot[`revenue_growth_${suffix}`];
    const earnings = snapshot[`earnings_growth_${suffix}`];
    if (
      revenue !== null &&
      earnings !== null &&
      Math.abs(earnings - revenue) > ONE_OFF_GAP
    )
      notes.push(noteOneOff(period, revenue, earnings));
  }

  const company = { symbol: symbolOf(stock.ticker), name: stock.name };
  const newsItems: NewsItem[] = news
    // Stored under older rules, perhaps; the rows stay in the database.
    .filter((n) => !irrelevanceReason(n.headline, company))
    .sort((a, b) => Date.parse(b.published_at) - Date.parse(a.published_at))
    .slice(0, MAX_PACK_NEWS)
    .map((n, i) => ({
      id: `N${i + 1}`,
      headline: n.headline,
      source: n.source,
      sourcesCount: n.sources_count ?? 1,
      date: istDate(new Date(n.published_at)),
      url: n.url,
    }));

  const limited = limitedData(classified, newsItems.length);
  return {
    ...(limited ? { limited } : {}),
    ticker: stock.ticker,
    name: stock.name,
    sector: stock.sector,
    industry: stock.industry,
    asOf: snapshot.as_of,
    notes,
    facts,
    news: newsItems,
    missing,
  };
}

/** Rows the pack is built from (DB only; never calls external APIs). */
export async function loadPackRows(ticker: string, db: AdminClient) {
  const [stock, snapshot, news, banks, tradingDay] = await Promise.all([
    db
      .from("stocks")
      .select("ticker, name, sector, industry, is_financial")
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
      .select("headline, source, url, published_at, sources_count")
      .eq("ticker", ticker)
      .order("published_at", { ascending: false })
      .limit(MAX_PACK_NEWS + SPARE_NEWS),
    db
      .from("bank_metrics")
      .select("*")
      .order("period_end", { ascending: false }),
    readTradingDay(db, ticker),
  ]);
  for (const r of [stock, snapshot, news, banks])
    if (r.error) throw new Error(`db: ${r.error.message}`);
  if (!stock.data || !snapshot.data)
    throw new TickerNotFoundError(ticker, "db");
  // Newest filing per bank (rows are sorted newest first).
  const latest = new Map<string, BankRow>();
  for (const b of banks.data ?? [])
    if (!latest.has(b.ticker)) latest.set(b.ticker, b);
  return {
    stock: stock.data,
    // A snapshot is stored under the day it was fetched. What it holds dates from
    // the last trading day: on a weekend or holiday that is an earlier one.
    snapshot: { ...snapshot.data, as_of: tradingDay ?? snapshot.data.as_of },
    news: news.data ?? [],
    bank: latest.get(ticker) ?? null,
    peerBanks: [...latest.values()].filter((b) => b.ticker !== ticker),
  };
}

export async function buildDataPack(
  input: string,
  db: AdminClient,
): Promise<DataPack> {
  const rows = await loadPackRows(normalizeTicker(input), db);
  return assembleDataPack(
    rows.stock,
    rows.snapshot,
    rows.news,
    rows.bank,
    rows.peerBanks,
  );
}

/** Citation ID of the i-th pack note (0-based): NOTE1, NOTE2... */
export const noteId = (i: number) => `NOTE${i + 1}`;

/** Compact plain text for LLM prompts. Every line carries its citation ID. */
export function toPromptText(pack: DataPack): string {
  const lines = [
    `STOCK: ${pack.name} (${pack.ticker})`,
    `SECTOR: ${pack.sector ?? "unknown"}${pack.industry ? ` / ${pack.industry}` : ""}`,
    `DATA AS OF: ${pack.asOf}`,
    ...(pack.notes.length
      ? ["", "NOTES", ...pack.notes.map((n, i) => `[${noteId(i)}] ${n}`)]
      : []),
    "",
    "FACTS",
    ...pack.facts.map(
      (f) => `[${f.id}] ${f.label}: ${f.display} (${f.source}, ${f.asOf})`,
    ),
    "",
    "NEWS",
    ...(pack.news.length
      ? pack.news.map((n) => {
          const more =
            n.sourcesCount > 1 ? ` (+${n.sourcesCount - 1} more)` : "";
          return `[${n.id}] ${n.date} · ${n.source}${more} · ${n.headline}`;
        })
      : ["(no recent news)"]),
    "",
    `MISSING (no data, do not guess): ${pack.missing.length ? pack.missing.join("; ") : "none"}`,
  ];
  return lines.join("\n");
}
