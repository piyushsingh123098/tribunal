import { describe, expect, it } from "vitest";
import type { AdminClient } from "@/lib/db/server";
import type { SnapshotMetrics } from "./ingest";
import {
  assembleDataPack,
  buildDataPack,
  classifyFacts,
  FACT_DEFS,
  formatCrore,
  formatValue,
  NOTE_BANK_METRICS_UNAVAILABLE,
  noteBasisDiffers,
  toPromptText,
  limitedData,
  type ClassifiedFact,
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
  roce: 0.4312,
  operating_margin: 0.83988,
  net_margin: 0.66585,
  debt_to_equity: 0.00599,
  current_ratio: 1.938,
  revenue_growth_yoy: 0.107,
  earnings_growth_yoy: 0.122,
  revenue_growth_annual: 0.1534,
  earnings_growth_annual: 0.1921,
  return_1m: 0.0312,
  return_6m: -0.0841,
  return_1y: -0.2229,
  dma_50: 108.8934,
  dma_200: 119.2384,
  volatility_1y: 0.3121,
  max_drawdown_1y: -0.3792,
  pos_in_52w_range: 0.1557,
};

const iex = {
  ticker: "IEX.NS",
  name: "Indian Energy Exchange Limited",
  sector: "Financial Services",
  industry: "Capital Markets",
  is_financial: false,
};
const snap = {
  as_of: "2026-12-14",
  fiscal_year: "FY26",
  quality_flags: [],
  ...metrics,
};
const news = [
  {
    headline: "IEX volumes rise 12% in November",
    source: "Moneycontrol",
    url: "https://x/1",
    published_at: "2026-12-10T06:30:00Z",
    sources_count: 3,
  },
  {
    headline: "IEX shares fall after CERC order",
    source: "Business Standard",
    url: "https://x/2",
    published_at: "2026-12-11T04:15:00Z",
  },
];
const pack = assembleDataPack(iex, snap, news);

const bank = {
  ticker: "HDFCBANK.NS",
  name: "HDFC Bank Limited",
  sector: "Financial Services",
  industry: "Banks - Regional",
  is_financial: true,
};
const bankRow = {
  period: "Q2 FY27",
  period_end: "2026-09-30",
  gross_npa_pct: 1.33,
  net_npa_pct: 0.43,
  nim_pct: 3.4,
  casa_ratio_pct: null,
  nim_basis: "interest_earning_assets",
  casa_basis: "average",
  notes: "",
  capital_adequacy_pct: 19.6,
  advances_growth_yoy_pct: 9.9,
  deposits_growth_yoy_pct: -1.5,
};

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
    expect(formatValue(0.0133, "pct2")).toBe("1.33%");
    expect(formatValue(42.31, "x1")).toBe("42.3x");
    expect(formatValue(0.00599, "x2")).toBe("0.01x");
    expect(formatValue(1.938, "ratio")).toBe("1.94");
  });
});

describe("catalogue", () => {
  it("has unique, never-reused IDs F1..F36", () => {
    const ids = FACT_DEFS.map((d) => d.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(
      [...ids].sort((a, b) => Number(a.slice(1)) - Number(b.slice(1))),
    ).toEqual(Array.from({ length: 36 }, (_, i) => `F${i + 1}`));
  });

  it("orders groups Price → Valuation → Quality → Balance sheet → Banking → Growth → Technical", () => {
    const groups = [...new Set(FACT_DEFS.map((d) => d.group))];
    expect(groups).toEqual([
      "Price",
      "Valuation",
      "Quality",
      "Balance sheet",
      "Banking",
      "Growth",
      "Technical",
    ]);
  });
});

describe("assembleDataPack (non-financial)", () => {
  it("keeps fixed IDs, fiscal-year labels and no banking facts", () => {
    expect(pack.facts.find((f) => f.label.startsWith("P/E"))?.id).toBe("F7");
    expect(pack.facts.find((f) => f.id === "F12")).toMatchObject({
      label: "ROCE (FY26)",
      asOf: "FY26",
      source: "computed",
    });
    expect(pack.facts.find((f) => f.id === "F34")?.label).toBe(
      "Revenue growth (FY26 vs FY25)",
    );
    expect(pack.facts.find((f) => f.id === "F17")?.label).toBe(
      "Revenue growth (latest quarter, YoY)",
    );
    expect(pack.facts.some((f) => f.source === "company filing")).toBe(false);
    expect(pack.missing).toEqual([]);
    expect(pack.notes).toEqual([]);
  });

  it("lists rejected values as implausible and loss-year growth with its reason", () => {
    const p = assembleDataPack(
      iex,
      {
        ...snap,
        ev_ebitda: null,
        earnings_growth_annual: null,
        quality_flags: [
          { field: "ev_ebitda", value: 995, reason: "out_of_range" },
          {
            field: "earnings_growth_annual",
            value: null,
            reason: "base_year_loss",
          },
        ],
      },
      [],
    );
    expect(p.facts.map((f) => f.id)).not.toContain("F9");
    expect(p.missing).toEqual([
      "EV/EBITDA (implausible source value, excluded)",
      "Earnings growth (FY26 vs FY25) (prior year was a loss; growth % not meaningful)",
    ]);
  });

  it("numbers news newest first with outlet counts", () => {
    expect(pack.news.map((n) => [n.id, n.source, n.sourcesCount])).toEqual([
      ["N1", "Business Standard", 1],
      ["N2", "Moneycontrol", 3],
    ]);
  });
});

describe("assembleDataPack (financial)", () => {
  const bankSnap = {
    ...snap,
    ev_ebitda: null,
    debt_to_equity: null,
    current_ratio: null,
    roce: null,
  };

  it("excludes non-bank metrics and notes that bank metrics are unavailable", () => {
    const p = assembleDataPack(bank, bankSnap, []);
    const ids = p.facts.map((f) => f.id);
    for (const id of ["F9", "F12", "F13", "F15", "F16"])
      expect(ids).not.toContain(id);
    expect(p.missing).toEqual([]); // n/a metrics are not "missing"; the note covers banking
    expect(p.notes).toEqual([NOTE_BANK_METRICS_UNAVAILABLE]);
  });

  it("adds curated banking facts from the company filing", () => {
    const p = assembleDataPack(bank, bankSnap, [], bankRow);
    expect(p.facts.find((f) => f.id === "F27")).toEqual({
      id: "F27",
      label: "Gross NPA",
      value: expect.closeTo(0.0133, 12),
      unit: "%",
      display: "1.33%",
      source: "company filing",
      asOf: "Q2 FY27",
    });
    expect(p.facts.find((f) => f.id === "F33")?.display).toBe("-1.50%");
    expect(p.missing).toEqual(["CASA ratio (quarterly average)"]);
    expect(p.notes).toEqual([
      "Bank metrics sourced from the company's quarterly filing (Q2 FY27).",
    ]);
  });

  it("includes the filing notes on one line, right after the source note", () => {
    const row = {
      ...bankRow,
      notes: "Excluding FCNR(B),\n loans grew 24.1%. ",
    };
    expect(assembleDataPack(bank, bankSnap, [], row).notes).toEqual([
      "Bank metrics sourced from the company's quarterly filing (Q2 FY27).",
      "Filing notes (Q2 FY27): Excluding FCNR(B), loans grew 24.1%.",
    ]);
  });

  it("shows the basis in the label and notes when banks use different ones", () => {
    const mine = { ...bankRow, nim_pct: 3.32, casa_ratio_pct: 30.67 };
    const notesWith = (peer: Partial<Record<keyof typeof mine, unknown>>) =>
      assembleDataPack(bank, bankSnap, [], mine, [
        { ...mine, ...peer } as typeof mine,
      ]).notes;

    const text = toPromptText(assembleDataPack(bank, bankSnap, [], mine));
    expect(text).toContain("NIM (interest-earning assets): 3.32%");
    expect(text).toContain("CASA ratio (quarterly average): 30.67%");

    expect(notesWith({})).toHaveLength(1); // same bases: only the source note
    expect(notesWith({ nim_basis: "unstated" })).toContain(
      noteBasisDiffers("NIM"),
    );
    expect(notesWith({ casa_basis: "period_end" })).toContain(
      noteBasisDiffers("CASA ratio"),
    );
    expect(notesWith({ nim_basis: "unstated", nim_pct: null })).toHaveLength(1);
  });

  it("warns when bank metrics are more than 6 months old", () => {
    const p = assembleDataPack(
      bank,
      { ...bankSnap, as_of: "2027-04-15" },
      [],
      bankRow,
    );
    expect(p.notes).toContain(
      "Bank metrics are stale (Q2 FY27); newer results may be available.",
    );
  });

  it("classifies every fact for the coverage report", () => {
    const statuses = classifyFacts(bank, bankSnap, null).map((c) => c.status);
    expect(statuses.filter((s) => s === "not_applicable")).toHaveLength(5);
    expect(statuses.filter((s) => s === "missing")).toHaveLength(7); // banking, no filing data
  });
});

describe("growth divergence note", () => {
  const notes = (over: Partial<typeof snap>) =>
    assembleDataPack(iex, { ...snap, ...over }, []).notes.filter((n) =>
      n.startsWith("Quarterly"),
    );

  it("warns for HDFCBANK revenue (+80.8% vs +5.2%) and keeps both facts", () => {
    const p = assembleDataPack(
      bank,
      { ...snap, revenue_growth_yoy: 0.808, revenue_growth_annual: 0.0523 },
      [],
      bankRow,
    );
    expect(p.notes).toContain(
      "Quarterly revenue growth (+80.8%) differs sharply from full-year growth (+5.2%); the quarter may include one-off items or data errors. Don't rely on the quarterly figure alone.",
    );
    expect(p.facts.map((f) => f.id)).toEqual(
      expect.arrayContaining(["F17", "F34"]),
    );
  });

  it("warns for JYOTHYLAB earnings (-87.9% vs -10.2%)", () => {
    expect(
      notes({ earnings_growth_yoy: -0.879, earnings_growth_annual: -0.1023 }),
    ).toEqual([
      "Quarterly earnings growth (-87.9%) differs sharply from full-year growth (-10.2%); the quarter may include one-off items or data errors. Don't rely on the quarterly figure alone.",
    ]);
  });

  it("stays quiet within 40 points or when either figure is missing", () => {
    expect(
      notes({ revenue_growth_yoy: 0.5, revenue_growth_annual: 0.12 }),
    ).toEqual([]);
    expect(
      notes({ earnings_growth_yoy: 2, earnings_growth_annual: null }),
    ).toEqual([]);
  });
});

describe("one-off note", () => {
  const notes = (over: Partial<typeof snap>) =>
    assembleDataPack(iex, { ...snap, ...over }, []).notes.filter((n) =>
      n.includes("moved far more than"),
    );

  it("warns for ITC FY26 (revenue +4.8%, earnings -40.5%)", () => {
    // ITC's latest quarter (+3.9% vs -18.8%) stays under 30 points.
    expect(
      notes({
        fiscal_year: "FY26",
        revenue_growth_yoy: 0.039,
        earnings_growth_yoy: -0.188,
        revenue_growth_annual: 0.048,
        earnings_growth_annual: -0.405,
      }),
    ).toEqual([
      "FY26: revenue +4.8%, earnings -40.5%. Earnings moved far more than revenue; the period may include one-off items (e.g. demergers, exceptional gains). Don't rely on this figure alone.",
    ]);
  });

  it("checks the latest quarter too", () => {
    expect(
      notes({ revenue_growth_yoy: 0.1, earnings_growth_yoy: 0.45 }),
    ).toEqual([
      expect.stringMatching(
        /^Latest quarter: revenue \+10\.0%, earnings \+45\.0%\./,
      ),
    ]);
  });

  it("names revenue when revenue is the outlier (HDFCBANK quarter)", () => {
    expect(
      notes({ revenue_growth_yoy: 0.808, earnings_growth_yoy: 0.213 }),
    ).toEqual([
      expect.stringContaining("Revenue moved far more than earnings;"),
    ]);
  });

  it("stays quiet within 30 points or when a figure is missing", () => {
    expect(
      notes({ revenue_growth_annual: 0.1, earnings_growth_annual: 0.39 }),
    ).toEqual([]);
    expect(notes({ earnings_growth_annual: null })).toEqual([]);
  });
});

describe("valuation-opinion headlines", () => {
  it("leaves them out of the pack and fills the slot", () => {
    const many = Array.from({ length: 16 }, (_, i) => ({
      ...news[0]!,
      headline:
        i === 0
          ? "ITC (NSEI:ITC) Stock May Be Trading At A Premium To Cash Flow"
          : `IEX story ${i}`,
      published_at: new Date(Date.UTC(2026, 11, 14) - i * 3.6e6).toISOString(),
    }));
    const { news: items } = assembleDataPack(iex, snap, many);
    expect(items).toHaveLength(15);
    expect(items[0]).toMatchObject({ id: "N1", headline: "IEX story 1" });
  });
});

describe("toPromptText", () => {
  it("matches the snapshot (non-financial)", () => {
    expect(toPromptText(pack)).toMatchSnapshot();
  });
  it("prints sector and industry, or just the sector without one", () => {
    expect(toPromptText(pack)).toContain(
      "SECTOR: Financial Services / Capital Markets\n",
    );
    expect(toPromptText({ ...pack, industry: null })).toContain(
      "SECTOR: Financial Services\n",
    );
  });
  it("prints notes first for a bank", () => {
    const text = toPromptText(
      assembleDataPack(bank, { ...snap, roce: null }, [], bankRow),
    );
    expect(text).toMatch(
      /DATA AS OF: 2026-12-14\n\nNOTES\n\[NOTE1\] Bank metrics sourced/,
    );
    expect(text).toContain("[F27] Gross NPA: 1.33% (company filing, Q2 FY27)");
  });
});

describe("buildDataPack", () => {
  /** Answers every query with the table's rows; single-row ones with the first. */
  const dbWith = (tables: Record<string, object[]>) =>
    ({
      from: (table: string) => {
        const data = tables[table] ?? [];
        const q = {
          select: () => q,
          eq: () => q,
          order: () => q,
          limit: () => q,
          maybeSingle: async () => ({ data: data[0] ?? null, error: null }),
          then: (done: (v: unknown) => void) => done({ data, error: null }),
        };
        return q;
      },
    }) as unknown as AdminClient;
  // Fetched on Saturday 26 December, after the holiday on the 25th.
  const tables = {
    stocks: [iex],
    snapshots: [{ ...snap, as_of: "2026-12-26" }],
  };

  it("dates the pack by the last trading day, not by the fetch", async () => {
    const db = dbWith({ ...tables, price_history: [{ date: "2026-12-24" }] });
    const built = await buildDataPack("IEX", db);
    expect(built.asOf).toBe("2026-12-24");
    expect(built.facts.find((f) => f.id === "F1")!.asOf).toBe("2026-12-24");
    expect(toPromptText(built)).toContain("DATA AS OF: 2026-12-24");
  });

  it("keeps the fetch date when no closes are stored", async () => {
    const built = await buildDataPack("IEX", dbWith(tables));
    expect(built.asOf).toBe("2026-12-26");
  });
});

describe("a stock with little data", () => {
  const headlines = (n: number) =>
    Array.from({ length: n }, (_, i) => ({
      ...news[0]!,
      headline: `IEX volumes rise ${i + 10}% in November`,
    }));
  const without = (...fields: (keyof typeof metrics)[]) => ({
    ...snap,
    ...Object.fromEntries(fields.map((f) => [f, null])),
  });

  it("is not one with all its figures and three headlines", () => {
    expect(assembleDataPack(iex, snap, headlines(3)).limited).toBeUndefined();
  });

  it("is one with fewer than three headlines", () => {
    expect(assembleDataPack(iex, snap, headlines(2)).limited).toMatch(
      /^Limited data for this stock: the verdict will be less reliable\. \d+ of \d+ figures and 2 recent headlines were found\.$/,
    );
    expect(assembleDataPack(iex, snap, headlines(1)).limited).toContain(
      "and 1 recent headline were found",
    );
    expect(assembleDataPack(iex, snap, []).limited).toContain(
      "and no recent headlines were found",
    );
  });

  it("is one below 80% of its figures, and not at 80%", () => {
    const def = (status: string, group = "Price") =>
      ({ status, def: { group } }) as unknown as ClassifiedFact;
    const mix = (found: number, gone: number, ...rest: ClassifiedFact[]) => [
      ...Array.from({ length: found }, () => def("present")),
      ...Array.from({ length: gone }, () => def("missing")),
      ...rest,
    ];
    expect(limitedData(mix(8, 2), 3)).toBeUndefined();
    expect(limitedData(mix(79, 21), 3)).toContain("79 of 100 figures");
    // Implausible values are gaps too; bank facts and n/a ones never count.
    expect(limitedData(mix(8, 2, def("implausible")), 3)).toContain("8 of 11");
    expect(
      limitedData(
        mix(8, 2, def("missing", "Banking"), def("not_applicable")),
        3,
      ),
    ).toBeUndefined();
  });

  it("isn't one for a bank whose filing isn't in yet", () => {
    const p = assembleDataPack(bank, snap, [
      ...[1, 2, 3].map((i) => ({
        ...news[0]!,
        headline: `HDFC Bank opens ${i}0 branches in Pune`,
      })),
    ]);
    expect(p.notes).toContain(NOTE_BANK_METRICS_UNAVAILABLE);
    expect(p.limited).toBeUndefined();
  });

  it("loses its warning when figures come back", () => {
    const thin = without(
      "pe",
      "pb",
      "roe",
      "roce",
      "net_margin",
      "operating_margin",
      "debt_to_equity",
    );
    expect(assembleDataPack(iex, thin, headlines(3)).limited).toBeDefined();
  });
});
