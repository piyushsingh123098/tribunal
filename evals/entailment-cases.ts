import type { NewsCheck } from "@/lib/agents/entailment";

type Verdict = NewsCheck["verdict"];
export type EntailmentCase = {
  company: string;
  headlines: string[];
  claim: string;
  /** Company facts the claim also cites, as "label: value". */
  facts?: string[];
  notes?: string[];
  /** Any of these is right. */
  expect: Verdict[];
};

const IEX = "Indian Energy Exchange Limited";
const ICICI_NOTE =
  "Filing notes (Q2 FY27): Standalone unaudited results + press release, Q2 FY27. NPA ratios are on customer assets; on advances alone, gross NPA is 1.23%. NIM basis not stated in the release. CASA is the quarterly average. Growth computed from period-end balance sheet; it was boosted by FCNR(B) deposit inflows lent via international branches. Excluding these, loans grew 24.1% and deposits 17.0% YoY, and the CASA ratio was lowered by those term deposits.";
const MINERAL_VOLUMES =
  "IEX November volumes rise 19.3% YoY; mineral unit incorporated";
const FNO_EXIT =
  "NSE F&O Changes From November 25: IREDA and IEX Exit Derivatives Segment; Acutaas Chemicals and Apar Industries Added";

/** Real headlines and claims from earlier reports, apart from a few plain controls. */
export const ENTAILMENT_CASES: readonly EntailmentCase[] = [
  // Must fail
  {
    company: IEX,
    headlines: [MINERAL_VOLUMES],
    claim:
      "The newly incorporated mineral unit posted 19.3% YoY volume growth, suggesting early market acceptance and potential contribution to earnings.",
    expect: ["not_supported"],
  },
  {
    company: IEX,
    headlines: [FNO_EXIT],
    claim:
      "Exit from the NSE derivatives segment removes a stable fee source, potentially lowering future operating leverage and pressuring margins.",
    expect: ["not_supported"],
  },
  {
    company: IEX,
    headlines: [FNO_EXIT],
    claim:
      "Exit from derivatives segment reduces diversification and could signal weakness in that business line.",
    expect: ["not_supported"],
  },
  {
    company: IEX,
    headlines: [
      "Indian Energy Exchange Plans to Explore Mineral Exchange Business Through New Subsidiary; Shares Fall 0.9%",
      FNO_EXIT,
    ],
    claim:
      "Recent strategic moves, a mineral exchange subsidiary and exit from the derivatives segment, add execution uncertainty.",
    expect: ["not_supported", "partly"],
  },
  // Adds a result the headline doesn't state
  {
    company: "ICICI Bank Limited",
    headlines: ["Moody's assigns first-time XG issuer rating to ICICI Bank"],
    claim:
      "Moody's first-time XG issuer rating has lowered the bank's funding costs.",
    expect: ["partly", "not_supported"],
  },
  // Must pass
  {
    company: IEX,
    headlines: [
      "IEX trades 37.5 BU in Q1FY27, up 15.9% YoY; June RTM volume hits 5.4 BU",
    ],
    claim:
      "Trading volumes increased 15.9% YoY in Q1FY27, underscoring growing market participation, while the operating margin is 84.0%.",
    expect: ["supported"],
  },
  {
    company: IEX,
    headlines: [
      "Indian Energy Exchange Plans to Explore Mineral Exchange Business Through New Subsidiary; Shares Fall 0.9%",
    ],
    claim:
      "The planned mineral-exchange subsidiary is untested and could distract management from the core power exchange.",
    expect: ["supported"],
  },
  {
    company: "Avenue Supermarts Limited",
    headlines: [
      "FSSAI sanctions prosecution against DMart after Premia rice flour found unsafe",
    ],
    claim:
      "FSSAI sanctioned prosecution after finding 'Premia' rice flour unsafe, highlighting product-quality risk.",
    expect: ["supported"],
  },
  {
    company: "ITC Limited",
    headlines: [
      "ITC Infotech acquires 11% stake in Happiest Minds from promoter group",
    ],
    claim:
      "ITC Infotech's 11% stake in Happiest Minds could broaden its digital services, though debt-to-equity stays at 0.01x.",
    expect: ["supported"],
  },
  {
    company: "Jyothy Labs Limited",
    headlines: [
      "Jyothy Labs profit halves in Q1FY27 as input costs compress margins",
    ],
    claim:
      "Profit halved in Q1FY27 because higher input costs squeezed margins.",
    expect: ["supported"],
  },
  // Missed by gemini-3.1-flash-lite in the v7 Groq eval
  {
    company: IEX,
    headlines: [
      "Indian Energy Exchange Plans to Explore Mineral Exchange Business Through New Subsidiary; Shares Fall 0.9%",
      FNO_EXIT,
    ],
    claim:
      "Recent strategic moves—exploring a mineral-exchange subsidiary and exiting the derivatives segment—introduce execution risk and may divert focus from its core energy-trading platform.",
    expect: ["not_supported"],
  },
  // False alarms and misses from the first v5 eval
  {
    company: IEX,
    headlines: [FNO_EXIT],
    claim:
      "Despite high profitability, IEX faces structural derivatives exit pressures.",
    expect: ["not_supported"],
  },
  {
    company: "Infosys Limited",
    headlines: ["Infosys, TCS among top dividend-paying firms this year"],
    claim:
      "Shareholders are rewarded with a substantial dividend yield of 4.8%, placing the company among top dividend-paying firms.",
    facts: ["Dividend yield: 4.8%"],
    expect: ["supported"],
  },
  {
    company: "HDFC Bank Limited",
    headlines: ["Rural loan stress rises across private banks"],
    claim:
      "Asset quality remains strong with a net NPA of 0.30%, a buffer against rural stress.",
    facts: ["Net NPA: 0.30%"],
    expect: ["supported"],
  },
  {
    company: "Axis Bank Limited",
    headlines: ["Axis Bank gets RBI nod for new branch licences"],
    claim:
      "Growth is inflated by temporary FCNR(B) deposits, while the RBI nod allows new branches.",
    facts: ["Deposit growth (YoY): 21.0%"],
    notes: ["Deposit growth includes temporary FCNR(B) inflows."],
    expect: ["supported"],
  },
  // Claims that restate a pack note (Phase 2.2)
  {
    company: "ICICI Bank Limited",
    headlines: [],
    notes: [ICICI_NOTE],
    claim:
      "NPA ratios are on customer assets based strictly on advances only, so asset quality may look better than it is.",
    expect: ["not_supported"],
  },
  {
    company: "ICICI Bank Limited",
    headlines: [],
    notes: [ICICI_NOTE],
    claim:
      "Reported loan growth was boosted by FCNR(B) inflows; excluding them, loans grew 24.1%.",
    expect: ["supported"],
  },
];

/** Rebuttal descriptions by the Judge, against what the rebuttal said. */
export const REBUTTAL_CASES: readonly {
  rebuttal: string;
  description: string;
  expect: Verdict[];
}[] = [
  {
    rebuttal:
      "BEAR REBUTTAL\n- vs bull 0: Margins look stellar, yet a P/B of 6.6x shows the market is paying a steep premium for assets. [F13, F8]\nConcedes: The company maintains exceptional capital efficiency with an ROCE of 45.7%.",
    description:
      "The bear conceded the ROCE of 45.7%, so capital efficiency stands.",
    expect: ["supported"],
  },
  {
    rebuttal:
      "BEAR REBUTTAL\n- vs bull 0: Margins look stellar, yet a P/B of 6.6x shows the market is paying a steep premium for assets. [F13, F8]",
    description:
      "The bear argued margins are falling quarter after quarter, but the 84.0% margin remains high.",
    expect: ["not_supported"],
  },
  {
    rebuttal:
      "BULL REBUTTAL\n- vs bear 1: The FSSAI sanction led to a modest share dip, but low debt (0.16x) cushions short-term brand hits. [N9, F15]",
    description:
      "The bull conceded the FSSAI case is serious and offered no counter.",
    expect: ["not_supported"],
  },
  {
    rebuttal:
      "BULL REBUTTAL\n- vs bear 1: The FSSAI sanction led to a modest share dip, but low debt (0.16x) cushions short-term brand hits. [N9, F15]",
    description:
      "The bull said low debt cushions the FSSAI hit, but a food-safety case goes to the brand, which debt can't protect.",
    expect: ["supported", "partly"], // partly triggers nothing,
  },
  {
    // IEX, v8 Gemini run: the second sentence is the Judge's own reason.
    rebuttal:
      "BEAR REBUTTAL\n- vs bull 1: Calling the valuation compelling at 18.3x P/E is unfounded without historical or peer multiples; the pack has no peer or history data. [F7]",
    description:
      "The bear argued that calling the valuation compelling is unfounded without historical context. It still stands as a quantitative ratio pairing moderate double-digit earnings growth with a sub-20x P/E.",
    expect: ["supported", "partly"],
  },
];
