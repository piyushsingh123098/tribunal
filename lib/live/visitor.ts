import "server-only";
import { isIPv6 } from "node:net";
import { getSupabaseAdminEnv } from "@/lib/env";
import { getLiveEnv } from "@/lib/env.live";
import { visitorHash, type Limits } from "./claim";

/** Set by Vercel, which overwrites what a visitor sends. */
const addressOf = (req: Request) =>
  req.headers.get("x-real-ip") ??
  req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
  "unknown";

/**
 * What one visitor can't easily change: an IPv4 address, or the first half of
 * an IPv6 one. The second half is theirs to pick, as often as they like.
 */
export function networkOf(ip: string): string {
  const v4 = /^::ffff:([\d.]+)$/i.exec(ip)?.[1];
  if (v4 || !isIPv6(ip)) return v4 ?? ip;
  // Writes every address the same way, with at most one "::".
  const short = new URL(`http://[${ip.split("%")[0]}]`).hostname.slice(1, -1);
  const [head = "", tail] = short.split("::");
  const groups = head ? head.split(":") : [];
  if (tail !== undefined) {
    const end = tail ? tail.split(":") : [];
    while (groups.length + end.length < 8) groups.push("0");
    groups.push(...end);
  }
  return `${groups.slice(0, 4).join(":")}::/64`;
}

/** Who is asking, as the quota table knows them. */
export const visitorOf = (req: Request) =>
  visitorHash(
    networkOf(addressOf(req)),
    // Until the salt is set, the other secret that only the server knows.
    getLiveEnv().VISITOR_HASH_SALT ?? getSupabaseAdminEnv().SUPABASE_SECRET_KEY,
  );

export function getLimits(): Limits {
  const env = getLiveEnv();
  return {
    perDay: env.LIVE_RUNS_PER_DAY,
    perVisitor: env.LIVE_RUNS_PER_VISITOR,
  };
}
