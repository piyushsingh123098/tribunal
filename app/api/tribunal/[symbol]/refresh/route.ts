import { revalidatePath, revalidateTag } from "next/cache";
import { InvalidTickerError } from "@/lib/data/errors";
import { normalizeTicker, symbolOf } from "@/lib/data/ticker";
import { getAdminClient } from "@/lib/db/server";

/** Long enough for the job's own call and for visitors who come back late. */
const WINDOW_MS = 60 * 60_000;

/**
 * Show a just-saved report at once instead of within the hour. Called by the
 * job and by the pages that watched. It needs no secret: it only acts when the
 * database says that this stock's live trial has just finished.
 */
export async function POST(
  _req: Request,
  { params }: RouteContext<"/api/tribunal/[symbol]/refresh">,
) {
  try {
    const ticker = normalizeTicker((await params).symbol);
    const { count, error } = await getAdminClient()
      .from("live_runs")
      .select("id", { count: "exact", head: true })
      .eq("ticker", ticker)
      .eq("status", "done")
      .gte("finished_at", new Date(Date.now() - WINDOW_MS).toISOString());
    if (error) throw new Error(`db read live_runs: ${error.message}`);
    if (!count) return Response.json({ refreshed: false }, { status: 409 });
    // The data both pages read, then the pages themselves.
    revalidateTag(`stock:${ticker}`, { expire: 0 });
    revalidateTag("docket", { expire: 0 });
    revalidatePath(`/stock/${symbolOf(ticker)}`);
    revalidatePath("/");
    return Response.json({ refreshed: true });
  } catch (e) {
    if (e instanceof InvalidTickerError)
      return Response.json({ refreshed: false }, { status: 404 });
    console.error(e);
    return Response.json({ refreshed: false }, { status: 503 });
  }
}
