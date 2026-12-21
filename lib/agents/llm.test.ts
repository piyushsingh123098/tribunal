import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import {
  LLMInvalidOutputError,
  LLMRateLimitError,
  LLMUnavailableError,
} from "./errors";
import { RateLimiter, type Clock } from "./limiter";
import { createLLM } from "./llm";
import {
  groqProvider,
  parseRetryAfter,
  type CompletionRequest,
  type LLMProvider,
} from "./providers";

/** Time only moves when something sleeps. */
function fakeClock(): Clock & { slept: number[] } {
  let t = 1_000_000;
  const slept: number[] = [];
  return {
    slept,
    now: () => t,
    sleep: async (ms) => {
      slept.push(ms);
      t += ms;
    },
  };
}

type Step = string | Error;

/** Provider that plays back replies (text or errors); the last one repeats. */
function fakeProvider(name: string, steps: Step[]) {
  const requests: CompletionRequest[] = [];
  const provider: LLMProvider = {
    name,
    model: `${name}-model`,
    limits: { requestsPerMinute: 100, tokensPerMinute: 1_000_000 },
    complete: async (req) => {
      requests.push(req);
      const step = steps[Math.min(requests.length, steps.length) - 1]!;
      if (step instanceof Error) throw step;
      return { text: step, usage: { input: 10, output: 5 } };
    },
  };
  return { provider, requests };
}

const schema = z.object({ n: z.number() });
const call = { role: "bull", system: "s", user: "u", schema } as const;

function setup(a: Step[], b: Step[]) {
  const first = fakeProvider("groq", a);
  const second = fakeProvider("gemini", b);
  const clock = fakeClock();
  const llm = createLLM({
    providers: [first.provider, second.provider],
    clock,
    log: () => {},
  });
  return { llm, first, second, clock };
}

const rate = (ms: number | null = null) =>
  new LLMRateLimitError("groq", "429", ms);

describe("callLLM", () => {
  it("uses the first provider when it works", async () => {
    const { llm, second } = setup(['{"n":1}'], ['{"n":2}']);
    expect(await llm(call)).toMatchObject({
      data: { n: 1 },
      provider: "groq",
      model: "groq-model",
      usage: { input: 10, output: 5 },
    });
    expect(second.requests).toHaveLength(0);
  });

  it.each([
    ["429", rate()],
    ["5xx or timeout", new LLMUnavailableError("groq", "HTTP 503")],
    ["bad key", new LLMUnavailableError("groq", "HTTP 401", false)],
  ])("falls back on %s", async (_, error) => {
    const { llm } = setup([error], ['{"n":2}']);
    expect(await llm(call)).toMatchObject({
      data: { n: 2 },
      provider: "gemini",
    });
  });

  it("skips a rate-limited provider until its wait is over", async () => {
    const { llm, first, clock } = setup([rate(40_000), '{"n":1}'], ['{"n":2}']);
    await llm(call);
    expect((await llm(call)).provider).toBe("gemini");
    expect(first.requests).toHaveLength(1);
    await clock.sleep(40_000);
    expect((await llm(call)).provider).toBe("groq");
  });

  it("repairs invalid output once on the same provider, showing the error", async () => {
    const { llm, first, second } = setup(['{"n":"x"}', '{"n":3}'], []);
    const r = await llm(call);
    expect(r).toMatchObject({ data: { n: 3 }, provider: "groq" });
    expect(r.usage).toEqual({ input: 20, output: 10 });
    const turns = first.requests[1]!.turns;
    expect(turns.map((t) => t.role)).toEqual(["user", "assistant", "user"]);
    expect(turns[2]!.content).toMatch(/n: .*expected number/);
    expect(second.requests).toHaveLength(0);
  });

  it("moves on after a failed repair", async () => {
    const { llm, first } = setup(["not json"], ['```json\n{"n":4}\n```']);
    expect(await llm(call)).toMatchObject({
      data: { n: 4 },
      provider: "gemini",
    });
    expect(first.requests).toHaveLength(2);
  });

  it("waits a little longer each time when everything is down, then gives up", async () => {
    const down = new LLMUnavailableError("x", "HTTP 503");
    const burst = setup([down, down, '{"n":5}'], [down]);
    expect((await burst.llm(call)).data).toEqual({ n: 5 });
    expect(burst.clock.slept).toEqual([5_000, 15_000]);

    const outage = setup([down], [down]);
    await expect(outage.llm(call)).rejects.toBe(down);
    expect(outage.first.requests).toHaveLength(4);
  });

  it("throws the typed error when nothing works, without waiting out a daily limit", async () => {
    const daily = setup([rate(3_600_000)], [rate(3_600_000)]);
    await expect(daily.llm(call)).rejects.toBeInstanceOf(LLMRateLimitError);
    expect(daily.clock.slept).toEqual([]);
    const invalid = setup(["nope"], ["nope"]);
    await expect(invalid.llm(call)).rejects.toBeInstanceOf(
      LLMInvalidOutputError,
    );
    const badKeys = new LLMUnavailableError("x", "HTTP 401", false);
    await expect(setup([badKeys], [badKeys]).llm(call)).rejects.toBeInstanceOf(
      LLMUnavailableError,
    );
  });
});

describe("provider errors", () => {
  const reply = async (status: number, body: unknown, headers = {}) => {
    vi.stubEnv("GROQ_API_KEY", "k");
    vi.stubEnv("GEMINI_API_KEY", "k");
    vi.stubGlobal("fetch", async () =>
      Response.json(body, { status, headers }),
    );
    try {
      return await groqProvider("m")
        .complete({
          system: "",
          turns: [],
          temperature: 0,
          maxOutputTokens: 1,
          signal: AbortSignal.timeout(1000),
        })
        .catch((e: unknown) => e);
    } finally {
      vi.unstubAllGlobals();
      vi.unstubAllEnvs();
    }
  };

  it("maps HTTP failures to typed errors", async () => {
    expect(await reply(429, {}, { "retry-after": "7" })).toMatchObject({
      name: "LLMRateLimitError",
      retryAfterMs: 7000,
    });
    expect(await reply(503, {})).toMatchObject({
      name: "LLMUnavailableError",
      transient: true,
    });
    expect(await reply(401, {})).toMatchObject({
      name: "LLMUnavailableError",
      transient: false,
    });
    expect(
      await reply(400, {
        error: { code: "json_validate_failed", failed_generation: "{oops" },
      }),
    ).toMatchObject({ name: "LLMInvalidOutputError", raw: "{oops" });
  });

  it("keeps the account ID out of error messages", async () => {
    const e = await reply(429, {
      error: { message: "Rate limit in organization `org_01abc` reached" },
    });
    expect(String(e)).toContain("Rate limit in organization `org` reached");
  });

  it("parses retry hints", () => {
    expect(parseRetryAfter("7.5s")).toBe(7500);
    expect(parseRetryAfter("14m24s")).toBe(864_000);
    expect(parseRetryAfter("12")).toBe(12_000);
    expect(parseRetryAfter(null)).toBeNull();
    expect(parseRetryAfter("soon")).toBeNull();
  });
});

describe("RateLimiter", () => {
  it("waits for the minute window on requests and on tokens", async () => {
    const clock = fakeClock();
    const byRequests = new RateLimiter(
      { requestsPerMinute: 2, tokensPerMinute: 1000 },
      clock,
    );
    await byRequests.acquire(1);
    await byRequests.acquire(1);
    expect(clock.slept).toEqual([]);
    await byRequests.acquire(1);
    expect(clock.slept).toEqual([60_050]);

    const c2 = fakeClock();
    const byTokens = new RateLimiter(
      { requestsPerMinute: 99, tokensPerMinute: 1000 },
      c2,
    );
    (await byTokens.acquire(900)).settle(300);
    await byTokens.acquire(700); // fits once the first call settled at 300
    expect(c2.slept).toEqual([]);
    await byTokens.acquire(5000); // larger than the window: goes out alone
    expect(c2.slept).toHaveLength(1);
  });
});
