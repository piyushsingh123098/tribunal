import { connection } from "next/server";
import { getAdminClient } from "@/lib/db/server";
import { readQuota, type Quota } from "@/lib/live/claim";
import { getLaunch } from "@/lib/live/launch";
import { getLimits, visitorOf } from "@/lib/live/visitor";

/** How many live trials can still be started today, by anyone and by this visitor. */
export async function GET(req: Request) {
  await connection();
  const headers = { "cache-control": "private, no-store" };
  try {
    const quota: Quota = getLaunch()
      ? await readQuota(getAdminClient(), visitorOf(req), getLimits())
      : { open: false };
    return Response.json(quota, { headers });
  } catch (e) {
    console.error(e);
    return Response.json({ error: "unavailable" }, { status: 503, headers });
  }
}
