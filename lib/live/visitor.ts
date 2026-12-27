import "server-only";
import { getSupabaseAdminEnv } from "@/lib/env";
import { getLiveEnv } from "@/lib/env.live";
import { visitorHash, type Limits } from "./claim";

/** Set by Vercel, which overwrites what a visitor sends. */
const addressOf = (req: Request) =>
  req.headers.get("x-real-ip") ??
  req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
  "unknown";

/** Who is asking, as the quota table knows them. */
export const visitorOf = (req: Request) =>
  visitorHash(addressOf(req), getSupabaseAdminEnv().SUPABASE_SECRET_KEY);

export function getLimits(): Limits {
  const env = getLiveEnv();
  return {
    perDay: env.LIVE_RUNS_PER_DAY,
    perVisitor: env.LIVE_RUNS_PER_VISITOR,
  };
}
