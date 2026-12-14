/**
 * Derived metrics from daily history. Pure functions, no I/O.
 * Conventions: returns/volatility/drawdown are decimals (0.18 = 18%).
 * Input bars must be sorted oldest → newest with finite closes.
 * Any metric without enough history returns null (never 0).
 */

export type Bar = {
  date: string; // YYYY-MM-DD (exchange-local)
  open: number | null;
  high: number | null;
  low: number | null;
  close: number;
  volume: number | null;
};

export const TRADING_DAYS_PER_YEAR = 252;
/** A trailing return needs a bar within this many days before the target date. */
const MAX_GAP_DAYS = 7;
/** Volatility needs at least this many daily returns. */
const MIN_RETURNS_FOR_VOL = 60;

const DAY_MS = 86_400_000;
const toMs = (date: string) => Date.parse(`${date}T00:00:00Z`);

/** Calendar date `months` before `date` (clamped to month end: Mar 31 − 1M → Feb 28/29). */
export function monthsBefore(date: string, months: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() - months);
  const lastDay = new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0),
  ).getUTCDate();
  d.setUTCDate(Math.min(day, lastDay));
  return d.toISOString().slice(0, 10);
}

/** Bars within the trailing window (date > last date − months). */
export function trailingWindow(bars: Bar[], months: number): Bar[] {
  const last = bars.at(-1);
  if (!last) return [];
  const start = monthsBefore(last.date, months);
  return bars.filter((b) => b.date > start);
}

/**
 * Return from the last close on or before (last date − months) to the latest close.
 * Null if history doesn't reach back that far (within MAX_GAP_DAYS).
 */
export function trailingReturn(bars: Bar[], months: number): number | null {
  const last = bars.at(-1);
  if (!last) return null;
  const target = monthsBefore(last.date, months);
  let base: Bar | undefined;
  for (const b of bars) {
    if (b.date <= target) base = b;
    else break;
  }
  if (!base || base === last) return null;
  if (toMs(target) - toMs(base.date) > MAX_GAP_DAYS * DAY_MS) return null;
  if (base.close <= 0) return null;
  return last.close / base.close - 1;
}

/** Simple moving average of the last `n` closes. */
export function sma(bars: Bar[], n: number): number | null {
  if (n <= 0 || bars.length < n) return null;
  let sum = 0;
  for (const b of bars.slice(-n)) sum += b.close;
  return sum / n;
}

/** Annualised volatility: sample std dev of daily log returns × √252. */
export function annualisedVolatility(bars: Bar[]): number | null {
  const rets: number[] = [];
  for (let i = 1; i < bars.length; i++) {
    const prev = bars[i - 1]!.close;
    const cur = bars[i]!.close;
    if (prev > 0 && cur > 0) rets.push(Math.log(cur / prev));
  }
  if (rets.length < MIN_RETURNS_FOR_VOL) return null;
  const mean = rets.reduce((a, b) => a + b, 0) / rets.length;
  const variance =
    rets.reduce((a, r) => a + (r - mean) ** 2, 0) / (rets.length - 1);
  return Math.sqrt(variance) * Math.sqrt(TRADING_DAYS_PER_YEAR);
}

/** Largest peak-to-trough fall in closes, as a decimal ≤ 0 (e.g. −0.32). */
export function maxDrawdown(bars: Bar[]): number | null {
  if (bars.length < 2) return null;
  let peak = -Infinity;
  let worst = 0;
  for (const b of bars) {
    peak = Math.max(peak, b.close);
    if (peak > 0) worst = Math.min(worst, b.close / peak - 1);
  }
  return worst;
}

/** Where `price` sits in [low, high]: 0 = at the low, 1 = at the high. Clamped. */
export function positionInRange(
  price: number | null,
  low: number | null,
  high: number | null,
): number | null {
  if (price === null || low === null || high === null || high <= low)
    return null;
  return Math.min(1, Math.max(0, (price - low) / (high - low)));
}

/** 52-week high/low from bars (uses intraday high/low when present, else close). */
export function rangeFromBars(
  bars: Bar[],
): { low: number; high: number } | null {
  const window = trailingWindow(bars, 12);
  if (window.length === 0) return null;
  let low = Infinity;
  let high = -Infinity;
  for (const b of window) {
    low = Math.min(low, b.low ?? b.close);
    high = Math.max(high, b.high ?? b.close);
  }
  return { low, high };
}

export type DerivedMetrics = {
  return_1m: number | null;
  return_6m: number | null;
  return_1y: number | null;
  dma_50: number | null;
  dma_200: number | null;
  volatility_1y: number | null;
  max_drawdown_1y: number | null;
  pos_in_52w_range: number | null;
};

/**
 * All derived metrics. `price`, `week52Low` and `week52High` come from the quote
 * when available; otherwise the latest close and the bars' own range are used.
 */
export function computeMetrics(
  bars: Bar[],
  quote: {
    price: number | null;
    week52Low: number | null;
    week52High: number | null;
  } = {
    price: null,
    week52Low: null,
    week52High: null,
  },
): DerivedMetrics {
  const year = trailingWindow(bars, 12);
  const range = rangeFromBars(bars);
  const price = quote.price ?? bars.at(-1)?.close ?? null;
  return {
    return_1m: trailingReturn(bars, 1),
    return_6m: trailingReturn(bars, 6),
    return_1y: trailingReturn(bars, 12),
    dma_50: sma(bars, 50),
    dma_200: sma(bars, 200),
    volatility_1y: annualisedVolatility(year),
    max_drawdown_1y: maxDrawdown(year),
    pos_in_52w_range: positionInRange(
      price,
      quote.week52Low ?? range?.low ?? null,
      quote.week52High ?? range?.high ?? null,
    ),
  };
}
