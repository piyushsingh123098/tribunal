import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseAdminEnv } from "@/lib/env";
import type { Database } from "./types";

export type AdminClient = SupabaseClient<Database>;

let admin: AdminClient | undefined;

/**
 * Admin client using the secret key (sb_secret_…). Bypasses RLS — server code
 * only (API routes, scripts). Never expose it to the browser.
 */
export function getAdminClient(): AdminClient {
  if (!admin) {
    const env = getSupabaseAdminEnv();
    admin = createClient<Database>(
      env.NEXT_PUBLIC_SUPABASE_URL,
      env.SUPABASE_SECRET_KEY,
      {
        auth: { persistSession: false, autoRefreshToken: false },
      },
    );
  }
  return admin;
}
