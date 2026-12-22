import { describe, expect, it } from "vitest";
import {
  isShareListingChange,
  isValuationOpinion,
  collapseNearDuplicates,
  irrelevanceReason,
  isNearDuplicate,
} from "./news-filter";

// Real headlines stored by the Phase 1 ingest (Google News, Nov-Dec 2026).
const cases: [
  symbol: string,
  headline: string,
  expected: ReturnType<typeof irrelevanceReason>,
][] = [
  // kept
  [
    "INFY",
    "Infosys and TITAN Group Sign Long-Term AI and Digital Transformation Agreement",
    null,
  ],
  [
    "IEX",
    "IEX November volumes rise 19.3% YoY; mineral unit incorporated",
    null,
  ],
  [
    "IEX",
    "Indian Energy Exchange Limited Reports Operating Results for the Month Ended November 2026",
    null,
  ],
  [
    "LT",
    "L&T jumps over 2% on ₹2,500 crore battery storage project win in Gujarat",
    null,
  ],
  [
    "LT",
    "Larsen & Toubro to host investor meet at Kattupalli Shipyard on Dec 7",
    null,
  ],
  [
    "DMART",
    "DMart shares drop 1% as FSSAI declares Premia rice flour sample unsafe; all you need to know",
    null,
  ],
  [
    "DMART",
    "Avenue Supermarts opens new store in Barabanki, total stores reach 522",
    null,
  ],
  [
    "RELIANCE",
    "Reliance shares slide over 3%, extend losses for 4th straight day",
    null,
  ],
  [
    "RELIANCE",
    "Reliance Industries Share Price Gains as RIL Agrees to Pay ₹16,371 Crore to Settle KG Basin Gas Dispute",
    "price_move",
  ],
  [
    "ITC",
    "ITC Hotels shares surge 6.5% after Rs 2,367-crore block deal; BAT likely exits, ITC gains",
    null,
  ],
  [
    "ITC",
    "Cigarette Stock Jumps: ITC Rallies 4%, Up 11% In November; Here's Why",
    null,
  ],
  [
    "CAMS",
    "CAMS ESOP Allotment: 1,36,365 Shares Issued Under Scheme 2019",
    null,
  ],
  [
    "ONGC",
    "Oil and Natural Gas Corporation Limited Announces Appointment of Shri Sunil Kumar as Chairman, Effective Dec",
    null,
  ],
  ["INDIAMART", "Indiamart Q2 FY27 Results Preview & Trends", null],
  // listing pages
  [
    "CAMS",
    "Computer Age Mngt Ser Share Price - Live NSE: CAMS Stock Price & Chart",
    "listing_page",
  ],
  [
    "BPCL",
    "Bharat Petroleum Corporation Ltd – Share Price, Fundamentals & Ratios",
    "listing_page",
  ],
  [
    "LT",
    "Larsen and Toubro Ltd (LT) Share Price Today, Live Chart and News",
    "listing_page",
  ],
  [
    "ICICIBANK",
    "ICICI Bank Limited (IBN) Stock Price and Data",
    "listing_page",
  ],
  [
    "ICICIBANK",
    "ICICI Bank Share Price Prediction for Tomorrow: Key Levels for 4 Dec 2026",
    "listing_page",
  ],
  ["INDIAMART", "IndiaMART InterMESH Share Price", "listing_page"],
  [
    "IEX",
    "Indian Energy Exchange Share Price Target 2026 Forecast",
    "listing_page",
  ],
  // tip lists
  [
    "INFY",
    "Stocks to watch: SpiceJet, Swiggy, Ixigo, SML Mahindra, Infosys, Tata Steel",
    "tip_list",
  ],
  [
    "INFY",
    "Top stock picks: Analysts recommend Infosys, Zydus Life, Eternal and 4 others",
    "tip_list",
  ],
  [
    "ICICIBANK",
    "ICICI Bank, RIL, SBI: Jefferies Names 10 Stocks To Buy As India Defies A 20-Year Earnings Trend",
    "tip_list",
  ],
  ["ITC", "Stock to buy today: ITC (₹305)", "tip_list"],
  [
    "TCS",
    "Top Gainers & Losers Today, December 2, 2026 at 12:00 PM IST",
    "tip_list",
  ],
  [
    "ASIANPAINT",
    "Buy, Sell Or Hold: Bajaj Housing Finance, Asian Paints, HUL, Tata Power And Divi's Labs — Ask Profit",
    "tip_list",
  ],
  // not about the company
  [
    "IEX",
    "Green Energy Stocks Slide As Sensex Drops 1.8% Amid Broad Market Selling Pressure (24 November 2026)",
    "not_about_company",
  ],
  [
    "IEX",
    "News by CNBC TV18 on TradingView, 2026-12-04 — cnbctv:28dd3825e094b:0",
    "not_about_company",
  ],
  [
    "ITC",
    "BAT exits ITC Hotels, raising ₹6,187 crore to cut debt",
    "not_about_company",
  ],
  [
    "ITC",
    "GST Cancellation 2026: Stock & Capital Goods ITC Reversal – Section 29(5) & Rule 44",
    "not_about_company",
  ],
  [
    "LT",
    "L&T Technology Services promoter declares no encumbrance on 73.57% shares",
    "not_about_company",
  ],
  [
    "HDFCBANK",
    "Weekly Recap: HDFC Mutual Fund buys shares and Bank grants stock awards",
    "not_about_company",
  ],
  [
    "TCS",
    "Explainer: Why is India's Tata Sons facing pressure to list?",
    "not_about_company",
  ],
  [
    "RELIANCE",
    "Lotus Chocolate, Jio entities, RIIL notify KFin RTA office shift",
    "not_about_company",
  ],
  [
    "ASIANPAINT",
    "Weddings, festivals, price hikes to brighten Q3 outlook for paint companies",
    "not_about_company",
  ],
  [
    "RELIANCE",
    "Penny stock under ₹10 with strong fundamentals, high book value; do you own this Reliance Group share?",
    "not_about_company",
  ],
  [
    "INFY",
    "Infosys: Company Profile, Key People, Funding & Financials",
    "listing_page",
  ],
  [
    "HDFCBANK",
    "HDFC Bank Ltd (HDFA.HA) stock price, news, quote and history",
    "listing_page",
  ],
  [
    "ICICIBANK",
    "ICICI Bank Bonus Shares: Check Bonus History, Ratio Announcement, Record Record & Bonus Date",
    "listing_page",
  ],
  [
    "HDFCBANK",
    "HDFC Bank Stock Splits: Check Stock Splits History, Ratio, Face Value & Split Date",
    "listing_page",
  ],
  [
    "LT",
    "Stocks in news: L&T, UltraTech Cement, M&M, Tata Steel and Apollo Hospitals",
    "tip_list",
  ],
  [
    "LT",
    "L&T, Sun Pharma, Eicher Motors: Top stocks to trade — Check key levels, targets & stop loss",
    "tip_list",
  ],
  [
    "ICICIBANK",
    "Bajaj Housing Finance, ICICI Bank, Divi's Labs: Should you buy, hold or sell these stocks?",
    "tip_list",
  ],
  [
    "HDFCBANK",
    "Shriram Finance, HDFC Bank to Biocon: Which stocks should investors buy, hold or sell?",
    "tip_list",
  ],
  [
    "HDFCBANK",
    "HDFC Bank to Axis, DCB Bank: Ambit names 9 bank sector picks with 9% to 66% upside",
    "tip_list",
  ],
  [
    "HDFCBANK",
    "HDFC Bank Shares Surge 9%. Should You Buy, Hold Or Sell?",
    "analyst_opinion",
  ],
  [
    "RELIANCE",
    "Reliance Industries Stock in Focus as Company Enters Venezuela Oil Production With ONGC Videsh and Repsol",
    null,
  ],
  // Phase 1.5 follow-ups
  [
    "INFY",
    "Infosys Share Price, TCS Share Price Rise as Nifty IT Gains After Accenture Results; HAL Share Price Under Pressure",
    "price_move",
  ],
  [
    "INFY",
    "What do Accenture's Q1 results mean for TCS, Infosys, Wipro & other IT stocks? Check analysts' views & targets",
    "analyst_opinion",
  ],
  [
    "INFY",
    "Infosys (INFY)'s True Worth: Is the Tech Giant Significantly Undervalued?",
    "analyst_opinion",
  ],
  [
    "ICICIBANK",
    "Bernstein sees strong 2027 for Indian banks; HDFC Bank, ICICI Bank top preferred picks – Check target prices",
    "analyst_opinion",
  ],
  ["IEX", "Why Is Indian Energy Exchange Share Price Falling", "price_move"],
  [
    "IEX",
    "Indian Energy Exchange 52 Week Low Streak: IEX slides again",
    "price_move",
  ],
  ["IEX", "IEX Share Price Falls 25.96% YoY", "price_move"],
  [
    "TCS",
    "TCS Share Price Rises Over 3% to ₹2,461 Today After Jumping Nearly 5% as Indian IT Stocks Rally",
    "price_move",
  ],
  [
    "INFY",
    "SENSEX trades lower, NIFTY50 drops below 25,900 points as TCS, Infosys, other IT stocks extend losses",
    "sector_roundup",
  ],
  ["INFY", "Nifty IT falls 2.7% as HCL Tech, Infosys lead sell-off", null],
  [
    "DMART",
    "Avenue Supermarts reports INR67,000 crore turnover, targets 15% store expansion",
    null,
  ],
];

describe("irrelevanceReason (real headlines)", () => {
  it.each(cases)("%s: %s → %s", (symbol, headline, expected) => {
    expect(irrelevanceReason(headline, { symbol })).toBe(expected);
  });

  it("does not match short symbols inside words or in lower case", () => {
    expect(
      irrelevanceReason("April sales rise for auto makers", {
        symbol: "RELIANCE",
      }),
    ).toBe("not_about_company");
    expect(irrelevanceReason("Webcams demand rises", { symbol: "CAMS" })).toBe(
      "not_about_company",
    );
  });

  it("falls back to the company name for stocks without rules", () => {
    expect(
      irrelevanceReason("Tata Steel posts record output", {
        symbol: "TATASTEEL",
        name: "Tata Steel Limited",
      }),
    ).toBeNull();
    expect(
      irrelevanceReason("Steel prices fall", {
        symbol: "TATASTEEL",
        name: "Tata Steel Limited",
      }),
    ).toBe("not_about_company");
  });
});

describe("near-duplicates", () => {
  const d = (iso: string) => new Date(iso);

  it("treats syndicated rewrites as one story", () => {
    expect(
      isNearDuplicate(
        "HDFC Bank flat as stock hovers near ₹854",
        "HDFC Bank shares flat as stock hovers near ₹854",
      ),
    ).toBe(true);
    expect(
      isNearDuplicate(
        "Nifty IT Falls Over 1% as Tech Mahindra, Persistent Systems and Infosys Slide Despite Global AI Rally",
        "Nifty IT falls over 1% as Tech Mahindra, Persistent, Infosys slide; Indian IT stocks buck global AI rally",
      ),
    ).toBe(true);
  });

  it("keeps stories apart when the numbers differ", () => {
    expect(
      isNearDuplicate(
        "Rs 2,660 Puts Draw 2,040 Contracts on Tata Consultancy Services Ltd. as Stock Holds Above Key Moving Average",
        "Rs 2,700 Puts Draw 1,487 Contracts on Tata Consultancy Services Ltd. as Stock Holds Above Key Moving Average",
      ),
    ).toBe(false);
    expect(
      isNearDuplicate(
        "HDFC Bank shares slips 1% as early gains fade",
        "HDFC Bank holds flat after early gains fade",
      ),
    ).toBe(false);
  });

  it("keeps the earliest item and counts the outlets", () => {
    const items = [
      {
        headline: "HDFC Bank shares holds flat after early gains fade",
        publishedAt: d("2026-12-10T08:00:00Z"),
        id: "late",
      },
      {
        headline: "HDFC Bank holds flat after early gains fade",
        publishedAt: d("2026-12-10T06:00:00Z"),
        id: "early",
      },
      {
        headline: "HDFC Bank names new CFO",
        publishedAt: d("2026-12-10T07:00:00Z"),
        id: "other",
      },
    ];
    const { kept, merged } = collapseNearDuplicates(items);
    expect(kept.map((k) => [k.id, k.sourcesCount])).toEqual([
      ["early", 2],
      ["other", 1],
    ]);
    expect(merged.map((m) => [m.item.id, m.into.id])).toEqual([
      ["late", "early"],
    ]);
  });

  it("does not merge the same words more than 3 days apart, and sums existing counts", () => {
    const { kept } = collapseNearDuplicates([
      {
        headline: "IEX volumes rise",
        publishedAt: d("2026-12-01T00:00:00Z"),
        sourcesCount: 2,
      },
      {
        headline: "IEX volumes rise",
        publishedAt: d("2026-12-02T00:00:00Z"),
        sourcesCount: 3,
      },
      { headline: "IEX volumes rise", publishedAt: d("2026-12-09T00:00:00Z") },
    ]);
    expect(kept.map((k) => k.sourcesCount)).toEqual([5, 1]);
  });
});

describe("valuation-opinion headlines", () => {
  it.each([
    "ITC (NSEI:ITC) Stock May Be Trading At A Premium To Cash Flow",
    "Reliance Industries (NSEI:RELIANCE) Stock Looks Above Fair Value On Cash Flow",
    "HDFC Bank, ICICI Bank shares trade at a discount to global peers despite rally: Jefferies",
    "Is Infosys undervalued after the fall?",
    "Intrinsic value of DMart: a closer look",
  ])("drops: %s", (h) => {
    expect(isValuationOpinion(h)).toBe(true);
    expect(irrelevanceReason(h, { symbol: "ITC", name: "ITC Limited" })).toBe(
      "analyst_opinion",
    );
  });

  it.each([
    "DMart launches premium private label range",
    "ITC to sell hotels business at discount of 5% to market price", // no "discount to"
  ])("keeps: %s", (h) => expect(isValuationOpinion(h)).toBe(false));
});

describe("isShareListingChange", () => {
  it.each([
    "NSE F&O Changes From November 25: IREDA and IEX Exit Derivatives Segment; Acutaas Chemicals and Apar Industries Added",
    "CAMS added to F&O list from January",
    "IEX removed from futures and options segment",
    "IndiaMART included in MSCI Smallcap Index",
    "Jio Financial joins Nifty 50, BPCL dropped",
  ])("matches: %s", (h) => expect(isShareListingChange(h)).toBe(true));

  // All real stored headlines except the last two.
  it.each([
    "HDFC Bank flat even as RBI MPC lifts banking index",
    "ICICI Bank Shares Rank Among Top 10 MSCI Emerging Markets Index Constituents Alongside HDFC Bank",
    "Indian Energy Exchange Plans to Explore Mineral Exchange Business Through New Subsidiary; Shares Fall 0.9%",
    "ITC shares jump 4% to 5-month high as FMCG index tops sectoral gainers; know reason behind today’s...",
    "Reliance exits retail joint venture",
    "ONGC enters lithium mining",
  ])("leaves alone: %s", (h) => expect(isShareListingChange(h)).toBe(false));
});
