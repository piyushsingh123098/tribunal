import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { publicEnv } from "@/lib/env.public";

let client: SupabaseClient | undefined;

/** Public client using the anon key. Subject to RLS; safe in the browser. */
export function getBrowserClient(): SupabaseClient {
  client ??= createBrowserClient(
    publicEnv.NEXT_PUBLIC_SUPABASE_URL,
    publicEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );
  return client;
}
