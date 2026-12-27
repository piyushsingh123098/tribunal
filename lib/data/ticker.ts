import { InvalidTickerError } from "./errors";

/** NSE symbols: letters, digits, "&" and "-" (e.g. M&M, BAJAJ-AUTO), max 20 chars. */
const SYMBOL_RE = /^[A-Z0-9][A-Z0-9&-]{0,19}$/;

/**
 * Normalise user input to a Yahoo NSE ticker.
 * Accepts "IEX", "iex", "IEX.NS", "NSE:IEX" (any case, surrounding spaces) → "IEX.NS".
 */
export function normalizeTicker(input: string): string {
  let s = input.trim().toUpperCase();
  if (s.startsWith("NSE:")) s = s.slice(4).trim();
  if (s.endsWith(".NS")) s = s.slice(0, -3);
  if (!SYMBOL_RE.test(s)) throw new InvalidTickerError(input);
  return `${s}.NS`;
}

/**
 * Text that could be a company's name, tidied so that the same question is
 * always asked in the same words. Null if it can't be one.
 */
export function asCompanyQuery(text: string): string | null {
  const query = text.trim().replace(/\s+/g, " ").toLowerCase();
  return /^[\p{L}\p{N}][\p{L}\p{N} &.,'()-]{1,39}$/u.test(query) ? query : null;
}

/** "IEX.NS" → "IEX". */
export function symbolOf(ticker: string): string {
  return normalizeTicker(ticker).slice(0, -3);
}
