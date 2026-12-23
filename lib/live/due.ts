import { SHOWCASE_TICKERS } from "@/lib/data/showcase";

/** Stocks off the docket have no evening update, so their data ages with the report. */
const OFF_DOCKET_DAYS = 7;

/**
 * May a stock with this report have a new trial? Only on newer data: the same
 * data is never argued over twice.
 */
export function isDue(
  ticker: string,
  report: { asOf: string },
  latestData: string | null,
  now = new Date(),
): boolean {
  if (SHOWCASE_TICKERS.includes(ticker))
    return latestData !== null && latestData > report.asOf;
  const age = now.getTime() - Date.parse(`${report.asOf}T00:00:00+05:30`);
  return age >= OFF_DOCKET_DAYS * 86_400_000;
}
