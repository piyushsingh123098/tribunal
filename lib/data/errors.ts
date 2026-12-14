/** Typed errors for the data layer. Callers branch on `instanceof`. */

export class InvalidTickerError extends Error {
  readonly name = "InvalidTickerError";
  constructor(readonly input: string) {
    super(`Invalid NSE ticker: "${input}"`);
  }
}

export class TickerNotFoundError extends Error {
  readonly name = "TickerNotFoundError";
  constructor(
    readonly ticker: string,
    readonly source: DataSource,
  ) {
    super(`Ticker not found on ${source}: ${ticker}`);
  }
}

export type DataSource = "yahoo" | "google-news" | "db";

/** A fetch that failed after all retries (network, timeout, HTTP or parse error). */
export class FetchFailedError extends Error {
  readonly name = "FetchFailedError";
  constructor(
    readonly source: DataSource,
    readonly operation: string,
    readonly attempts: number,
    options?: { cause?: unknown },
  ) {
    const cause =
      options?.cause instanceof Error
        ? options.cause.message
        : String(options?.cause);
    super(
      `${source} ${operation} failed after ${attempts} attempt(s): ${cause}`,
      options,
    );
  }
}

export function errorMessage(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}
