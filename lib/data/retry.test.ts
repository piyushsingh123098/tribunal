import { describe, expect, it } from "vitest";
import { FetchFailedError, TickerNotFoundError } from "./errors";
import { withRetry } from "./retry";

const opts = { source: "yahoo", operation: "test", baseDelayMs: 1 } as const;

describe("withRetry", () => {
  it("retries then succeeds", async () => {
    let calls = 0;
    const result = await withRetry(async () => {
      calls++;
      if (calls < 3) throw new Error("flaky");
      return "ok";
    }, opts);
    expect(result).toBe("ok");
    expect(calls).toBe(3);
  });

  it("gives up with a typed error after 1 + 2 attempts", async () => {
    let calls = 0;
    const p = withRetry(async () => {
      calls++;
      throw new Error("down");
    }, opts);
    await expect(p).rejects.toBeInstanceOf(FetchFailedError);
    await expect(p).rejects.toThrow("after 3 attempt(s): down");
    expect(calls).toBe(3);
  });

  it("does not retry an unknown ticker", async () => {
    let calls = 0;
    const p = withRetry(async () => {
      calls++;
      throw new TickerNotFoundError("NOPE.NS", "yahoo");
    }, opts);
    await expect(p).rejects.toBeInstanceOf(TickerNotFoundError);
    expect(calls).toBe(1);
  });

  it("times out a hung call", async () => {
    const p = withRetry(() => new Promise<never>(() => {}), {
      ...opts,
      timeoutMs: 20,
      retries: 0,
    });
    await expect(p).rejects.toBeInstanceOf(FetchFailedError);
  });
});
