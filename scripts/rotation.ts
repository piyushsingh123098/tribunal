/** Which showcase stocks get a new report today. */

export type Standing = {
  ticker: string;
  /** When its newest report that the site can show was made, if there is one. */
  latest: string | null;
  /** It has a report, but in a format the site no longer shows. */
  outdated?: boolean;
};

/** 15 stocks over 5 weekdays. */
export const PER_DAY = 3;
/** While some stocks have no report: about what Groq's daily tokens cover. */
export const PER_DAY_FILLING = 4;

/** The IST calendar date of a timestamp. */
export const istDay = (at: string | Date) =>
  new Date(at).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

/**
 * Stocks without a report first (outdated ones before never-tried ones), then
 * the oldest reports. Reports already made today count towards the day's share,
 * so running it twice doesn't spend the tokens twice, and a missed day is
 * caught up on by itself.
 */
export function pickForToday(stocks: Standing[], now = new Date()): Standing[] {
  const today = istDay(now);
  const isDone = (s: Standing) => !!s.latest && istDay(s.latest) === today;
  const missing = stocks
    .filter((s) => !s.latest)
    .sort((a, b) => Number(!!b.outdated) - Number(!!a.outdated));
  const oldest = stocks
    .filter((s) => s.latest && !isDone(s))
    .sort((a, b) => Date.parse(a.latest!) - Date.parse(b.latest!));
  const share = missing.length ? PER_DAY_FILLING : PER_DAY;
  const left = Math.max(0, share - stocks.filter(isDone).length);
  return [...missing, ...oldest].slice(0, left);
}
