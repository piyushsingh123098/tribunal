import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { env } from "@/lib/env";

let admin: SupabaseClient | undefined;

/**
 * Admin client using the service role key. Bypasses RLS — server code only
 * (API routes, scripts). Never expose it to the browser.
 */
export function getAdminClient(): SupabaseClient {
  admin ??= createClient(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.SUPABASE_SERVICE_ROLE_KEY,
    {
      auth: { persistSession: false, autoRefreshToken: false },
    },
  );
  return admin;
}
