/**
 * Headline relevance and near-duplicate rules for Google News results.
 * Pure functions: used at ingest and by the one-off stored-news cleanup.
 */

type CompanyRule = {
  /** Names the media use for the company. Short ALL-CAPS aliases match case-sensitively. */
  aliases: string[];
  /** Phrases removed before matching: other companies that share a name. */
  exclude?: RegExp[];
};

/** Keyed by NSE symbol. Stocks not listed here fall back to their own name and symbol. */
export const COMPANY_RULES: Record<string, CompanyRule> = {
  RELIANCE: {
    aliases: ["Reliance Industries", "Reliance", "RIL"],
    exclude: [
      /reliance (power|infra\w*|capital|communications|nippon|general|home finance|group)/gi,
    ],
  },
  TCS: { aliases: ["TCS", "Tata Consultancy"] },
  INFY: { aliases: ["Infosys", "INFY"] },
  HDFCBANK: { aliases: ["HDFC Bank"] },
  ICICIBANK: { aliases: ["ICICI Bank"] },
  ITC: {
    aliases: ["ITC"],
    // ITC Hotels is a separately listed company; "ITC" in GST news is input tax credit.
    exclude: [/ITC Hotels/gi, /ITC reversal/gi, /input tax credit/gi],
  },
  LT: {
    aliases: ["Larsen", "L&T"],
    // Separately listed group companies.
    exclude: [
      /L&T Technology Services/gi,
      /L&T Finance/gi,
      /LTIMindtree/gi,
      /\bLTTS\b/g,
    ],
  },
  ASIANPAINT: { aliases: ["Asian Paints"] },
  BPCL: { aliases: ["BPCL", "Bharat Petroleum"] },
  ONGC: { aliases: ["ONGC", "Oil and Natural Gas", "Oil & Natural Gas"] },
  IEX: { aliases: ["IEX", "Indian Energy Exchange"] },
  CAMS: { aliases: ["CAMS", "Computer Age Management", "Computer Age Mngt"] },
  INDIAMART: { aliases: ["IndiaMART", "Indiamart"] },
  JYOTHYLAB: { aliases: ["Jyothy"] },
  DMART: { aliases: ["DMart", "D-Mart", "DMART", "Avenue Supermarts"] },
};

/** Quote pages and SEO price pages: no news content. */
const LISTING_PAGE =
  /share price today|stock price today|(share|stock) price,? live|live (nse|bse|chart)|price chart|stock price (&|and) (chart|data)|fundamentals (&|and) ratios|forecast (&|and) analyst predictions|price prediction|stock prediction|company profile|price, news, quote|bonus shares: check|stock splits: check|share price target|(share|stock) price\s*$/i;

/** Multi-stock tip lists and trading calls. */
const TIP_LIST =
  /stocks? to (buy|watch|trade)|stocks in news|which stocks should|hold or sell these stocks|top picks|stock picks|multibagger|stock ideas|stock of the day|buy,? sell or hold|trade spotlight|stocks radar|top gainers (&|and) losers|names \d+ [\w ]*(stocks|picks)/i;

/** Price-move pages. Both directions, so the filter doesn't skew bullish or bearish. */
const PRICE_PAGE = /(share|stock) price/i;
const PRICE_MOVE =
  /\b(rises?|rising|falls?|falling|gains?|gaining|today|live)\b/i;
const PRICE_STREAK = /52[- ]week (low|high) streak/i;

/** Analyst calls. "targets 15% store expansion" is a company goal, so it stays. */
const ANALYST_OPINION =
  /\btarget\b|\btargets\b(?! \d)|(top|preferred) picks|undervalued|overvalued|buy or sell|should you buy|worth it/i;

/** Someone's view of the share's worth: an opinion, not news about the business. */
const VALUATION_OPINION =
  /\b(?:premium to|discount to|fair value|intrinsic value|undervalued|overvalued)\b/i;

/** True for "May Be Trading At A Premium To Cash Flow" and the like. */
export const isValuationOpinion = (headline: string): boolean =>
  VALUATION_OPINION.test(headline);

/** Market or sector roundups: kept only if the company is named early on. */
const ROUNDUP = /\b(nifty|sensex|stocks|stock markets?|sectors?|sectoral)\b/i;
const ROUNDUP_NAME_WITHIN = 60;

export type DropReason =
  | "listing_page"
  | "tip_list"
  | "price_move"
  | "analyst_opinion"
  | "sector_roundup"
  | "not_about_company";

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function aliasRegex(alias: string): RegExp {
  const caseSensitive = alias.length <= 5 && alias === alias.toUpperCase();
  // Letter/digit boundaries so "L&T" and "D-Mart" work and "RIL" doesn't match "April".
  return new RegExp(
    `(?<![\\p{L}\\p{N}])${escapeRe(alias)}(?![\\p{L}\\p{N}])`,
    caseSensitive ? "u" : "iu",
  );
}

/** Company name as the media write it: legal suffixes dropped. */
function shortName(name: string): string {
  return name
    .replace(/\s+(limited|ltd\.?)$/i, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Why a headline is not useful for this stock, or null if it is relevant. */
export function irrelevanceReason(
  headline: string,
  company: { symbol: string; name?: string | null },
): DropReason | null {
  if (LISTING_PAGE.test(headline)) return "listing_page";
  if (TIP_LIST.test(headline)) return "tip_list";
  if (
    PRICE_STREAK.test(headline) ||
    (PRICE_PAGE.test(headline) && PRICE_MOVE.test(headline))
  )
    return "price_move";
  if (ANALYST_OPINION.test(headline) || isValuationOpinion(headline))
    return "analyst_opinion";
  const rule = COMPANY_RULES[company.symbol];
  const aliases = rule?.aliases ?? [
    company.symbol,
    ...(company.name ? [shortName(company.name)] : []),
  ];
  let text = headline;
  for (const ex of rule?.exclude ?? [])
    text = text.replace(ex, (m) => " ".repeat(m.length)); // keep positions
  const names = (t: string) => aliases.some((a) => aliasRegex(a).test(t));
  if (!names(text)) return "not_about_company";
  return ROUNDUP.test(headline) && !names(text.slice(0, ROUNDUP_NAME_WITHIN))
    ? "sector_roundup"
    : null;
}

const LISTING_MOVE =
  "exit(?:s|ed)?|enters?|entry|add(?:s|ed)|removed?|removal|join(?:s|ed)?|drop(?:s|ped)|includ(?:es?|ed)|inclusion|exclud(?:es?|ed)|exclusion|changes?|ban(?:ned)?";
const either = (a: string, b: string) =>
  new RegExp(
    `\\b(?:${a})\\b.*\\b(?:${b})\\b|\\b(?:${b})\\b.*\\b(?:${a})\\b`,
    "i",
  );
const FNO_LIST_CHANGE = either(
  "F&O|futures (?:and|&) options|derivatives? segment",
  LISTING_MOVE,
);
const INDEX_LIST_CHANGE =
  /\b(?:added to|joins?|enters?|included in|inclusion in|removed from|dropped from|exits?|excluded from|exclusion from)\b[^.;:]{0,40}\b(?:index|indices|nifty|sensex|msci|ftse)\b/i;

/**
 * True when a headline is about which stocks an exchange or index provider
 * lists, e.g. "IEX Exit Derivatives Segment". Agents read that as the company
 * leaving a business, so the news check gets a hint with these and
 * `treatsListingAsBusiness` fails claims that do it anyway.
 */
export const isShareListingChange = (headline: string): boolean =>
  FNO_LIST_CHANGE.test(headline) || INDEX_LIST_CHANGE.test(headline);

// ---------------------------------------------------------------- near-duplicates

const STOPWORDS = new Set(
  "a an the and or of in on to for at by from with as is are its it after amid despite over up down shares share stock stocks ltd limited".split(
    " ",
  ),
);

export function headlineTokens(headline: string): Set<string> {
  return new Set(
    headline
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^\p{L}\p{N}\s]/gu, " ")
      .split(/\s+/)
      .filter((t) => t && !STOPWORDS.has(t)),
  );
}

export function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  for (const t of a) if (b.has(t)) inter++;
  return inter / (a.size + b.size - inter);
}

/** Same story if headlines share this much of their words and are within the window. */
export const NEAR_DUPLICATE_SIMILARITY = 0.75;
export const NEAR_DUPLICATE_WINDOW_DAYS = 3;

/** Numbers in a headline ("2,660", "1.6%", "7"). Different numbers mean different stories. */
export function headlineNumbers(headline: string): string {
  return [...headline.matchAll(/\d[\d,.]*/g)]
    .map((m) => m[0].replace(/[,.]+$/, "").replace(/,/g, ""))
    .sort()
    .join(" ");
}

/** True when two headlines tell the same story (similar words, same numbers). */
export function isNearDuplicate(a: string, b: string): boolean {
  return (
    headlineNumbers(a) === headlineNumbers(b) &&
    jaccard(headlineTokens(a), headlineTokens(b)) >= NEAR_DUPLICATE_SIMILARITY
  );
}

export type Collapsible = {
  headline: string;
  publishedAt: Date;
  sourcesCount?: number;
};

/**
 * Collapse near-duplicate headlines (one story syndicated by several outlets).
 * Keeps the EARLIEST item of each cluster and sets `sourcesCount` to the
 * cluster size (summing any existing counts). Returns kept items in input
 * order plus, for each dropped item, the item it was merged into.
 */
export function collapseNearDuplicates<T extends Collapsible>(
  items: T[],
): { kept: (T & { sourcesCount: number })[]; merged: { item: T; into: T }[] } {
  const byTime = [...items].sort(
    (a, b) => a.publishedAt.getTime() - b.publishedAt.getTime(),
  );
  const clusters: {
    head: T;
    tokens: Set<string>;
    numbers: string;
    count: number;
  }[] = [];
  const merged: { item: T; into: T }[] = [];
  const windowMs = NEAR_DUPLICATE_WINDOW_DAYS * 86_400_000;
  for (const it of byTime) {
    const tokens = headlineTokens(it.headline);
    const numbers = headlineNumbers(it.headline);
    const match = clusters.find(
      (c) =>
        it.publishedAt.getTime() - c.head.publishedAt.getTime() <= windowMs &&
        c.numbers === numbers &&
        jaccard(tokens, c.tokens) >= NEAR_DUPLICATE_SIMILARITY,
    );
    if (match) {
      match.count += it.sourcesCount ?? 1;
      merged.push({ item: it, into: match.head });
    } else
      clusters.push({ head: it, tokens, numbers, count: it.sourcesCount ?? 1 });
  }
  const counts = new Map(clusters.map((c) => [c.head, c.count]));
  const kept = items
    .filter((i) => counts.has(i))
    .map((i) => ({ ...i, sourcesCount: counts.get(i)! }));
  return { kept, merged };
}
