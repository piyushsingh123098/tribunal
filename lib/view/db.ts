import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/db/types";
import { getSupabaseAdminEnv } from "@/lib/env";

const TIMEOUT_MS = 8_000;

/**
 * The database for rendering pages, on the server only: the publishable key
 * can't read reports. Every request gives up after 8 s.
 */
export function pageDb(): SupabaseClient<Database> {
  const env = getSupabaseAdminEnv();
  return createClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.SUPABASE_SECRET_KEY,
    {
      auth: { persistSession: false },
      global: {
        fetch: (url, init) =>
          fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) }),
      },
    },
  );
}
