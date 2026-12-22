import "server-only";
import { z } from "zod";
import {
  CALL_TIMEOUT_MS,
  EXPECTED_OUTPUT_TOKENS,
  GEMINI,
  MAX_OUTPUT_TOKENS,
  GROQ,
  TEMPERATURE,
  type LLMRole,
} from "./config";
import {
  LLMInvalidOutputError,
  LLMRateLimitError,
  LLMUnavailableError,
  type LLMError,
} from "./errors";
import { RateLimiter, realClock, type Clock } from "./limiter";
import {
  geminiProvider,
  groqProvider,
  type LLMProvider,
  type Turn,
  type Usage,
} from "./providers";
import { normalizeText } from "./text";

export type LLMCall<T> = {
  role: LLMRole;
  system: string;
  user: string;
  schema: z.ZodType<T>;
};

export type LLMResult<T> = {
  data: T;
  provider: string;
  model: string;
  /** Tokens across every attempt this call needed. */
  usage: Usage;
  /** Time in provider requests; waiting for a rate-limit slot is not counted. */
  latencyMs: number;
  /** Replies rejected by the schema before this one was accepted. */
  invalidReplies: number;
};

export type CallLLM = <T>(call: LLMCall<T>) => Promise<LLMResult<T>>;

type Totals = Pick<
  LLMResult<unknown>,
  "usage" | "latencyMs" | "invalidReplies"
>;

/** A provider that asks for a longer pause than this has hit a daily limit. */
const MAX_WAIT_MS = 65_000;
/** Pauses between passes when every provider is down; free-tier 503s come in bursts. */
const OUTAGE_WAITS_MS = [5_000, 15_000, 40_000];
const PASSES = OUTAGE_WAITS_MS.length + 1;

/** 4 characters per token matched Groq's counts within 5% on real packs. */
const estimateTokens = (s: string) => Math.ceil(s.length / 4);

type Options = {
  providers: LLMProvider[];
  clock?: Clock;
  log?: (line: string) => void;
};

type ProviderState = {
  provider: LLMProvider;
  limiter: RateLimiter;
  /** Skip this provider until then (rate limited, or Infinity for a bad key). */
  blockedUntil: number;
  lastError?: LLMError;
};

const isLLMError = (e: unknown): e is LLMError =>
  e instanceof LLMRateLimitError ||
  e instanceof LLMInvalidOutputError ||
  e instanceof LLMUnavailableError;

/** Parse and validate a reply, or throw LLMInvalidOutputError with a message the model can act on. */
function parseOutput<T>(
  provider: string,
  text: string,
  schema: z.ZodType<T>,
): T {
  let json: unknown;
  try {
    const clean = normalizeText(text).trim();
    json = JSON.parse(clean.replace(/^```(?:json)?\s*|\s*```$/g, ""));
  } catch {
    throw new LLMInvalidOutputError(provider, "output is not valid JSON", text);
  }
  const r = schema.safeParse(json);
  if (r.success) return r.data;
  const issues = r.error.issues
    .slice(0, 8)
    .map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`)
    .join("; ");
  throw new LLMInvalidOutputError(provider, issues, text);
}

/** Build a callLLM with its own provider chain and limiters. */
export function createLLM({
  providers,
  clock = realClock,
  log = (line) => console.error(line),
}: Options): CallLLM {
  const states: ProviderState[] = providers.map((provider) => ({
    provider,
    limiter: new RateLimiter(provider.limits, clock),
    blockedUntil: 0,
  }));

  async function attempt<T>(
    { provider, limiter }: ProviderState,
    call: LLMCall<T>,
    turns: Turn[],
    total: Totals,
  ): Promise<T> {
    const inputEstimate = estimateTokens(
      call.system + turns.map((t) => t.content).join(""),
    );
    const slot = await limiter.acquire(inputEstimate + EXPECTED_OUTPUT_TOKENS);
    const start = clock.now();
    const line = (outcome: string) =>
      log(
        `[llm] ${call.role} ${provider.name}/${provider.model} ${clock.now() - start}ms ${outcome}`,
      );
    try {
      const { text, usage } = await provider.complete({
        system: call.system,
        turns,
        temperature: TEMPERATURE[call.role],
        maxOutputTokens: MAX_OUTPUT_TOKENS[call.role],
        signal: AbortSignal.timeout(CALL_TIMEOUT_MS),
      });
      slot.settle(usage.input + usage.output);
      total.usage.input += usage.input;
      total.usage.output += usage.output;
      const data = parseOutput(provider.name, text, call.schema);
      line(`ok in=${usage.input} out=${usage.output}`);
      return data;
    } catch (e) {
      if (e instanceof LLMInvalidOutputError) total.invalidReplies++;
      line(e instanceof Error ? `${e.name}: ${e.message}` : String(e));
      throw e;
    } finally {
      total.latencyMs += clock.now() - start;
    }
  }

  /** First try plus one repair round that shows the model its own mistake. */
  async function tryProvider<T>(
    state: ProviderState,
    call: LLMCall<T>,
    total: Totals,
  ): Promise<T> {
    const turns: Turn[] = [{ role: "user", content: call.user }];
    try {
      return await attempt(state, call, turns, total);
    } catch (e) {
      if (!(e instanceof LLMInvalidOutputError)) throw e;
      const repair = `Your previous reply was rejected: ${e.message}. Reply again with the complete corrected JSON object only.`;
      const retry: Turn[] = e.raw
        ? [
            ...turns,
            { role: "assistant", content: e.raw },
            { role: "user", content: repair },
          ]
        : [{ role: "user", content: `${call.user}\n\n${repair}` }];
      return attempt(state, call, retry, total);
    }
  }

  return async function callLLM<T>(call: LLMCall<T>): Promise<LLMResult<T>> {
    const total: Totals = {
      usage: { input: 0, output: 0 },
      latencyMs: 0,
      invalidReplies: 0,
    };

    for (let pass = 1; pass <= PASSES; pass++) {
      for (const state of states) {
        if (state.blockedUntil > clock.now()) continue;
        try {
          const data = await tryProvider(state, call, total);
          const { name, model } = state.provider;
          return { data, provider: name, model, ...total };
        } catch (e) {
          if (!isLLMError(e)) throw e;
          state.lastError = e;
          if (e instanceof LLMRateLimitError)
            state.blockedUntil = clock.now() + (e.retryAfterMs ?? 30_000);
          else if (e instanceof LLMUnavailableError)
            state.blockedUntil = e.transient
              ? clock.now() + (OUTAGE_WAITS_MS[pass - 1] ?? 0)
              : Infinity;
        }
      }
      // Everything failed. If one is only pausing briefly, wait and go round again.
      const wait = Math.min(...states.map((s) => s.blockedUntil)) - clock.now();
      if (pass === PASSES || wait > MAX_WAIT_MS) break;
      if (wait > 0) await clock.sleep(wait);
    }

    const errors = states.flatMap((s) => (s.lastError ? [s.lastError] : []));
    if (errors.length > 1) log(`[llm] ${call.role} failed on every provider`);
    throw (
      errors.at(-1) ?? new LLMUnavailableError("llm", "no provider available")
    );
  };
}

const CHAINS = {
  groq: [groqProvider(GROQ.model)],
  gemini: [geminiProvider(GEMINI.model), geminiProvider(GEMINI.backupModel)],
};
export type ProviderName = keyof typeof CHAINS;
export const PROVIDER_NAMES = Object.keys(CHAINS) as ProviderName[];

/** One provider with no fallback to the other, so eval runs stay comparable. */
export const callOnly = (name: ProviderName): CallLLM =>
  createLLM({ providers: CHAINS[name] });

/** Groq first, then Gemini and its backup model. */
export const callLLM: CallLLM = createLLM({
  providers: [...CHAINS.groq, ...CHAINS.gemini],
});

/** Last resort for the news check. At low reasoning it waved through known misreadings. */
const SMALL_GROQ = groqProvider(GROQ.smallModel, "medium");

/** For the news check: the cheapest models, whichever provider runs the debate. */
export const callChecker: CallLLM = createLLM({
  providers: [...CHAINS.gemini, SMALL_GROQ],
});
export const callCheckerBackup: CallLLM = createLLM({
  providers: [geminiProvider(GEMINI.backupModel)],
});
export const callCheckerFallback: CallLLM = createLLM({
  providers: [SMALL_GROQ],
});
