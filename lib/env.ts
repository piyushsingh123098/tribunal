import "server-only";
import { z } from "zod";
import { parseEnv } from "./env.shared";
import { publicSchema } from "./env.public";

/**
 * Server-only variables (secrets). Importing this file from a client component
 * fails the build thanks to `server-only`. Scripts run under tsx with
 * `--conditions=react-server` so the same guard resolves to a no-op there.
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

export type ServerEnv = z.infer<typeof serverSchema>;

export const env: ServerEnv = parseEnv(serverSchema, process.env);
export { publicEnv } from "./env.public";
