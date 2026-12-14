import {
  FetchFailedError,
  TickerNotFoundError,
  type DataSource,
} from "./errors";

export type RetryOptions = {
  source: DataSource;
  operation: string;
  timeoutMs?: number; // per attempt, default 10 s
  retries?: number; // extra attempts after the first, default 2
  baseDelayMs?: number; // backoff: base, base*3, ...; default 500 ms
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Run `fn` with a per-attempt timeout (passed in as an AbortSignal) and
 * retries with exponential backoff. Non-retryable errors (unknown ticker)
 * are rethrown immediately; everything else ends as a FetchFailedError.
 */
export async function withRetry<T>(
  fn: (signal: AbortSignal) => Promise<T>,
  {
    source,
    operation,
    timeoutMs = 10_000,
    retries = 2,
    baseDelayMs = 500,
  }: RetryOptions,
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    if (attempt > 0) await sleep(baseDelayMs * 3 ** (attempt - 1));
    const signal = AbortSignal.timeout(timeoutMs);
    try {
      return await raceSignal(fn(signal), signal);
    } catch (e) {
      if (e instanceof TickerNotFoundError) throw e;
      lastError = e;
    }
  }
  throw new FetchFailedError(source, operation, retries + 1, {
    cause: lastError,
  });
}

/** Reject when the signal aborts even if `fn` ignores it. */
function raceSignal<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(signal.reason ?? new Error("aborted"));
    if (signal.aborted) return onAbort();
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(
      (v) => {
        signal.removeEventListener("abort", onAbort);
        resolve(v);
      },
      (e: unknown) => {
        signal.removeEventListener("abort", onAbort);
        reject(e);
      },
    );
  });
}
