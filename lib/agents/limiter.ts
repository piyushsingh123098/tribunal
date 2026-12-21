import type { ProviderLimits } from "./config";

const WINDOW_MS = 60_000;

export type Clock = {
  now: () => number;
  sleep: (ms: number) => Promise<void>;
};

export const realClock: Clock = {
  now: Date.now,
  sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
};

type Entry = { at: number; tokens: number };

/**
 * In-process sliding window over requests and tokens per minute. Callers wait
 * in order until their call fits; `settle` replaces the reserved tokens with
 * what the call really used.
 */
export class RateLimiter {
  private entries: Entry[] = [];
  private queue: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly limits: ProviderLimits,
    private readonly clock: Clock = realClock,
  ) {}

  acquire(tokens: number): Promise<{ settle: (used: number) => void }> {
    const turn = this.queue.then(() => this.waitForRoom(tokens));
    this.queue = turn;
    return turn;
  }

  private async waitForRoom(tokens: number) {
    const { requestsPerMinute, tokensPerMinute } = this.limits;
    // A call bigger than the whole window can only go out alone.
    const need = Math.min(tokens, tokensPerMinute);
    for (;;) {
      const now = this.clock.now();
      this.entries = this.entries.filter((e) => now - e.at < WINDOW_MS);
      const used = this.entries.reduce((sum, e) => sum + e.tokens, 0);
      if (
        this.entries.length < requestsPerMinute &&
        used + need <= tokensPerMinute
      )
        break;
      await this.clock.sleep(this.entries[0]!.at + WINDOW_MS - now + 50);
    }
    const entry: Entry = { at: this.clock.now(), tokens: need };
    this.entries.push(entry);
    return {
      settle: (used: number) => {
        entry.tokens = used;
      },
    };
  }
}
