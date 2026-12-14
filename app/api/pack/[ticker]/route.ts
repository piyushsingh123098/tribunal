import { InvalidTickerError, TickerNotFoundError } from "@/lib/data/errors";
import { buildDataPack } from "@/lib/data/pack";
import { getAdminClient } from "@/lib/db/server";

// Debug only: returns the data pack the agents will see. 404 in production.

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ ticker: string }> },
) {
  if (process.env.NODE_ENV === "production") {
    return Response.json({ error: "Not found" }, { status: 404 });
  }
  const { ticker } = await params;
  try {
    return Response.json(await buildDataPack(ticker, getAdminClient()));
  } catch (e) {
    if (e instanceof InvalidTickerError)
      return Response.json({ error: e.message }, { status: 400 });
    if (e instanceof TickerNotFoundError) {
      return Response.json(
        { error: `${e.message}. Run: pnpm ingest --ticker ${ticker}` },
        { status: 404 },
      );
    }
    return Response.json(
      { error: e instanceof Error ? e.message : "Internal error" },
      { status: 500 },
    );
  }
}
