/**
 * Models and limits. Models were picked from the providers' live lists on
 * 2026-12-21 (`pnpm llm:check` re-checks them):
 *  - Groq: gpt-oss-120b is the only 70B-class-or-larger general model listed.
 *  - Gemini: 3.5 Flash-Lite. The larger Flash models (3.5 to 3.8) returned 503
 *    or timed out in three rounds of probing, so they make a poor fallback.
 *    3.1 Flash-Lite backs it up, because free-tier 503s hit one model at a time.
 */
export type AgentRole = "bull" | "bear" | "judge";

export type ProviderLimits = {
  requestsPerMinute: number;
  tokensPerMinute: number;
};

export const GROQ = {
  model: "openai/gpt-oss-120b",
  /**
   * Free tier: 8,000 tokens/min, 100 requests/day and 200,000 tokens/day. The
   * daily token cap bites first, at about 14 reports; after that Gemini takes over.
   */
  limits: { requestsPerMinute: 25, tokensPerMinute: 8_000 },
} as const;

export const GEMINI = {
  model: "gemini-3.5-flash-lite",
  backupModel: "gemini-3.1-flash-lite",
  limits: { requestsPerMinute: 10, tokensPerMinute: 200_000 },
} as const;

export const TEMPERATURE: Record<AgentRole, number> = {
  bull: 0.7,
  bear: 0.7,
  judge: 0.2,
};

/** Hard output cap, reasoning tokens included. */
export const MAX_OUTPUT_TOKENS: Record<AgentRole, number> = {
  bull: 2_200,
  bear: 2_200,
  judge: 2_600,
};

/** What a typical answer uses; the limiter reserves this, then settles to actual usage. */
export const EXPECTED_OUTPUT_TOKENS = 1_000;

export const CALL_TIMEOUT_MS = 60_000;

/** Bump with every prompt change and record its effect in evals/CHANGELOG.md. */
export const PROMPT_VERSION = "v3";
