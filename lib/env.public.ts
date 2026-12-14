import { z } from "zod";
import { parseEnv } from "./env.shared";

/**
 * Public (browser-safe) variables. Safe to import from client components.
 * Each var is read with a literal `process.env.NEXT_PUBLIC_*` so Next.js can inline it.
 */
export const publicSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z
    .string()
    .startsWith("sb_publishable_", "must start with sb_publishable_"),
});

export type PublicEnv = z.infer<typeof publicSchema>;

let publicEnv: PublicEnv | undefined;

/** Validated public env (cached). Lazy so server-only jobs don't need these vars. */
export function getPublicEnv(): PublicEnv {
  publicEnv ??= parseEnv(publicSchema, {
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  });
  return publicEnv;
}
