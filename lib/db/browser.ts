import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { publicEnv } from "@/lib/env.public";

let client: SupabaseClient | undefined;

/** Public client using the publishable key (sb_publishable_…). Subject to RLS; safe in the browser. */
export function getBrowserClient(): SupabaseClient {
  client ??= createBrowserClient(
    publicEnv.NEXT_PUBLIC_SUPABASE_URL,
    publicEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  );
  return client;
}
