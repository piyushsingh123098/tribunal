import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getPublicEnv } from "@/lib/env.public";
import type { Database } from "./types";

let client: SupabaseClient<Database> | undefined;

/** Public client using the publishable key (sb_publishable_…). Subject to RLS; safe in the browser. */
export function getBrowserClient(): SupabaseClient<Database> {
  if (!client) {
    const env = getPublicEnv();
    client = createBrowserClient<Database>(
      env.NEXT_PUBLIC_SUPABASE_URL,
      env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    );
  }
  return client;
}
