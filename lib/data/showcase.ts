/**
 * Showcase stocks (NSE symbols). All 15 were verified to resolve on Yahoo
 * (`<SYMBOL>.NS`) on 2026-12-14. If one stops resolving, drop it here rather
 * than guessing a replacement ticker.
 */
export const SHOWCASE_SYMBOLS = [
  "RELIANCE",
  "TCS",
  "INFY",
  "HDFCBANK",
  "ICICIBANK",
  "ITC",
  "LT",
  "ASIANPAINT",
  "BPCL",
  "ONGC",
  "IEX",
  "CAMS",
  "INDIAMART",
  "JYOTHYLAB",
  "DMART",
] as const;

export const SHOWCASE_TICKERS: readonly string[] = SHOWCASE_SYMBOLS.map(
  (s) => `${s}.NS`,
);
