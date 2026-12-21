import "server-only";
import { z } from "zod";
import { getLlmEnv } from "@/lib/env";
import { GEMINI, GROQ, type ProviderLimits } from "./config";
import {
  LLMInvalidOutputError,
  LLMRateLimitError,
  LLMUnavailableError,
} from "./errors";

export type Usage = { input: number; output: number };
export type Turn = { role: "user" | "assistant"; content: string };

export type CompletionRequest = {
  system: string;
  turns: Turn[];
  temperature: number;
  maxOutputTokens: number;
  signal: AbortSignal;
};

/** One JSON-mode completion. Failures are always one of the typed LLM errors. */
export type LLMProvider = {
  name: string;
  model: string;
  limits: ProviderLimits;
  complete: (req: CompletionRequest) => Promise<{ text: string; usage: Usage }>;
};

// ---------------------------------------------------------------- HTTP

const errorBody = z.object({
  error: z.object({
    message: z.string().optional(),
    code: z.union([z.string(), z.number()]).optional(),
    failed_generation: z.string().optional(),
    details: z.array(z.looseObject({})).optional(),
  }),
});

/** "7.66s", "2m59.5s", "1h2m" or plain seconds → ms. */
export function parseRetryAfter(raw: string | null | undefined): number | null {
  if (!raw) return null;
  if (/^\d+(\.\d+)?$/.test(raw)) return Number(raw) * 1000;
  const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+(?:\.\d+)?)s)?$/.exec(raw);
  if (!m || !m[0]) return null;
  const [h, min, s] = [m[1], m[2], m[3]].map((v) => Number(v ?? 0));
  return (h! * 3600 + min! * 60 + s!) * 1000;
}

async function postJson(
  provider: string,
  url: string,
  headers: Record<string, string>,
  body: unknown,
  signal: AbortSignal,
): Promise<unknown> {
  let res: Response;
  let payload: unknown;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify(body),
      signal,
    });
    payload = await res.json().catch(() => null);
  } catch (e) {
    const why = signal.aborted ? "timed out" : "network error";
    throw new LLMUnavailableError(
      provider,
      `${why} (${e instanceof Error ? e.message : String(e)})`,
    );
  }
  if (res.ok) return payload;

  const err = errorBody.safeParse(payload).data?.error;
  // Errors are saved in reports, which are public: keep the account ID out.
  const detail = (err?.message ?? "no details").replace(/\borg_\w+/g, "org");
  const message = `HTTP ${res.status}: ${detail.slice(0, 200)}`;
  if (res.status === 429 || res.status === 413) {
    const retryDelay = err?.details?.find((d) => "retryDelay" in d)?.retryDelay;
    throw new LLMRateLimitError(
      provider,
      message,
      parseRetryAfter(res.headers.get("retry-after")) ??
        parseRetryAfter(typeof retryDelay === "string" ? retryDelay : null),
    );
  }
  // Groq's JSON mode rejects malformed output with a 400 instead of returning it.
  if (err?.code === "json_validate_failed")
    throw new LLMInvalidOutputError(
      provider,
      "output is not valid JSON",
      err.failed_generation,
    );
  throw new LLMUnavailableError(provider, message, res.status >= 500);
}

function parseReply<T>(provider: string, schema: z.ZodType<T>, body: unknown) {
  const r = schema.safeParse(body);
  if (!r.success)
    throw new LLMUnavailableError(provider, "unexpected response shape");
  return r.data;
}

// ---------------------------------------------------------------- Groq

const groqReply = z.object({
  choices: z
    .array(z.object({ message: z.object({ content: z.string().nullish() }) }))
    .min(1),
  usage: z.object({ prompt_tokens: z.number(), completion_tokens: z.number() }),
});

export const groqProvider = (
  model: string,
  reasoning: "low" | "medium" = "low",
): LLMProvider => ({
  name: "groq",
  model,
  limits: GROQ.limits,
  async complete(req) {
    const body = await postJson(
      "groq",
      "https://api.groq.com/openai/v1/chat/completions",
      { authorization: `Bearer ${getLlmEnv().GROQ_API_KEY}` },
      {
        model,
        messages: [{ role: "system", content: req.system }, ...req.turns],
        temperature: req.temperature,
        max_completion_tokens: req.maxOutputTokens,
        reasoning_effort: reasoning,
        response_format: { type: "json_object" },
      },
      req.signal,
    );
    const { choices, usage } = parseReply("groq", groqReply, body);
    return {
      text: choices[0]!.message.content ?? "",
      usage: { input: usage.prompt_tokens, output: usage.completion_tokens },
    };
  },
});

// ---------------------------------------------------------------- Gemini

const geminiReply = z.object({
  candidates: z
    .array(
      z.object({
        content: z
          .object({
            parts: z
              .array(z.object({ text: z.string().optional() }))
              .optional(),
          })
          .optional(),
      }),
    )
    .optional(),
  usageMetadata: z.object({
    promptTokenCount: z.number().default(0),
    candidatesTokenCount: z.number().default(0),
    thoughtsTokenCount: z.number().default(0),
  }),
});

export const geminiProvider = (model: string): LLMProvider => ({
  name: "gemini",
  model,
  limits: GEMINI.limits,
  async complete(req) {
    const body = await postJson(
      "gemini",
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      { "x-goog-api-key": getLlmEnv().GEMINI_API_KEY },
      {
        systemInstruction: { parts: [{ text: req.system }] },
        contents: req.turns.map((t) => ({
          role: t.role === "assistant" ? "model" : "user",
          parts: [{ text: t.content }],
        })),
        generationConfig: {
          temperature: req.temperature,
          maxOutputTokens: req.maxOutputTokens,
          responseMimeType: "application/json",
        },
      },
      req.signal,
    );
    const { candidates, usageMetadata: u } = parseReply(
      "gemini",
      geminiReply,
      body,
    );
    const parts = candidates?.[0]?.content?.parts ?? [];
    return {
      text: parts.map((p) => p.text ?? "").join(""),
      usage: {
        input: u.promptTokenCount,
        output: u.candidatesTokenCount + u.thoughtsTokenCount,
      },
    };
  },
});

// ---------------------------------------------------------------- model lists

/** Model IDs each provider currently offers for text generation. */
export async function listGroqModels(): Promise<string[]> {
  const res = await fetch("https://api.groq.com/openai/v1/models", {
    headers: { authorization: `Bearer ${getLlmEnv().GROQ_API_KEY}` },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`groq models: HTTP ${res.status}`);
  const { data } = z
    .object({ data: z.array(z.object({ id: z.string() })) })
    .parse(await res.json());
  return data.map((m) => m.id).sort();
}

export async function listGeminiModels(): Promise<string[]> {
  const res = await fetch(
    "https://generativelanguage.googleapis.com/v1beta/models?pageSize=200",
    {
      headers: { "x-goog-api-key": getLlmEnv().GEMINI_API_KEY },
      signal: AbortSignal.timeout(15_000),
    },
  );
  if (!res.ok) throw new Error(`gemini models: HTTP ${res.status}`);
  const { models } = z
    .object({
      models: z.array(
        z.object({
          name: z.string(),
          supportedGenerationMethods: z.array(z.string()).default([]),
        }),
      ),
    })
    .parse(await res.json());
  return models
    .filter((m) => m.supportedGenerationMethods.includes("generateContent"))
    .map((m) => m.name.replace("models/", ""))
    .sort();
}
