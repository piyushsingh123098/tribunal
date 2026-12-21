import "server-only";
import { z } from "zod";
import { parseEnv } from "./env.shared";
import { publicSchema } from "./env.public";

/**
 * Server-only variables (secrets). Importing this file from a client component
 * fails the build thanks to `server-only`. Scripts run under tsx with
 * `--conditions=react-server` so the same guard resolves to a no-op there.
 *
 * Validation is lazy but cached: the app validates everything at startup via
 * instrumentation.ts (`getServerEnv()`), while jobs that only touch the DB
 * (e.g. the ingest cron) validate just the Supabase subset they need.
 */
export const serverSchema = publicSchema.extend({
  GROQ_API_KEY: z.string().min(1),
  GEMINI_API_KEY: z.string().min(1),
  SUPABASE_SECRET_KEY: z
    .string()
    .startsWith("sb_secret_", "must start with sb_secret_"),
  TELEGRAM_BOT_TOKEN: z.string().min(1),
  TELEGRAM_CHAT_ID: z.string().regex(/^-?\d+$/, "must be a numeric chat id"),
});

export const supabaseAdminSchema = serverSchema.pick({
  NEXT_PUBLIC_SUPABASE_URL: true,
  SUPABASE_SECRET_KEY: true,
});

export const llmSchema = serverSchema.pick({
  GROQ_API_KEY: true,
  GEMINI_API_KEY: true,
});

export type LlmEnv = z.infer<typeof llmSchema>;
export type ServerEnv = z.infer<typeof serverSchema>;
export type SupabaseAdminEnv = z.infer<typeof supabaseAdminSchema>;

let serverEnv: ServerEnv | undefined;
let supabaseAdminEnv: SupabaseAdminEnv | undefined;
let llmEnv: LlmEnv | undefined;

/** Every server variable. Throws EnvValidationError naming each bad one. */
export function getServerEnv(): ServerEnv {
  serverEnv ??= parseEnv(serverSchema, process.env);
  return serverEnv;
}

/** Only what the Supabase admin client needs (URL + secret key). */
export function getSupabaseAdminEnv(): SupabaseAdminEnv {
  supabaseAdminEnv ??= parseEnv(supabaseAdminSchema, process.env);
  return supabaseAdminEnv;
}

/** Only the LLM provider keys. */
export function getLlmEnv(): LlmEnv {
  llmEnv ??= parseEnv(llmSchema, process.env);
  return llmEnv;
}
