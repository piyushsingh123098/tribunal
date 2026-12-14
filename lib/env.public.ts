import { z } from "zod";
import { parseEnv } from "./env.shared";

/**
 * Public (browser-safe) variables. Safe to import from client components.
 * Each var is read with a literal `process.env.NEXT_PUBLIC_*` so Next.js can inline it.
 */
export const publicSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1),
});

export const publicEnv = parseEnv(publicSchema, {
  NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
});
