import "server-only";
import type { AdminClient } from "@/lib/db/server";

/**
 * Requests a minute to the routes that ask Yahoo Finance, so that nobody can
 * use the site as a free way to it. Far above what a person types.
 */
const LIMITS = {
  search: { perVisitor: 30, total: 200 },
  convene: { perVisitor: 6, total: 30 },
};

/** Counts this request, and says whether it may go ahead. */
export async function allowRequest(
  db: AdminClient,
  route: keyof typeof LIMITS,
  visitor: string,
): Promise<boolean> {
  const { perVisitor, total } = LIMITS[route];
  const { data, error } = await db.rpc("allow_request", {
    p_route: route,
    p_visitor: visitor,
    p_per_visitor: perVisitor,
    p_total: total,
  });
  if (error) throw new Error(`db rate limit: ${error.message}`);
  return data;
}
