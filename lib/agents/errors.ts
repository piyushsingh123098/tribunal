/** Typed errors for LLM calls. Callers branch on `instanceof`. */

/** The provider refused for quota reasons (429, or a request over its token limit). */
export class LLMRateLimitError extends Error {
  readonly name = "LLMRateLimitError";
  constructor(
    readonly provider: string,
    message: string,
    /** How long the provider asked us to wait, when it said so. */
    readonly retryAfterMs: number | null = null,
  ) {
    super(`${provider}: ${message}`);
  }
}

/** The provider answered, but not with JSON that fits the schema. */
export class LLMInvalidOutputError extends Error {
  readonly name = "LLMInvalidOutputError";
  constructor(
    readonly provider: string,
    message: string,
    /** What the model sent, for the repair prompt. */
    readonly raw: string = "",
    readonly usage: { input: number; output: number } = { input: 0, output: 0 },
  ) {
    super(`${provider}: ${message}`);
  }
}

/** Timeout, network failure, 5xx, or a rejected key/request. */
export class LLMUnavailableError extends Error {
  readonly name = "LLMUnavailableError";
  constructor(
    readonly provider: string,
    message: string,
    /** False when retrying cannot help (e.g. a bad API key). */
    readonly transient: boolean = true,
  ) {
    super(`${provider}: ${message}`);
  }
}

export type LLMError =
  LLMRateLimitError | LLMInvalidOutputError | LLMUnavailableError;
