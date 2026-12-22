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
];
