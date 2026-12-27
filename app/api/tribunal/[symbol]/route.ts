import { InvalidTickerError } from "@/lib/data/errors";
import { normalizeTicker } from "@/lib/data/ticker";
import { getAdminClient } from "@/lib/db/server";
import { convene, type Convened } from "@/lib/live/claim";
import { getLaunch } from "@/lib/live/launch";
import { allowRequest } from "@/lib/live/rate-limit";
import { getLimits, visitorOf } from "@/lib/live/visitor";

const STATUS: Record<Convened["state"], number> = {
  started: 202,
  joined: 200,
  cached: 200,
  busy: 409,
  visitor_limit: 429,
  day_limit: 429,
  no_such_stock: 404,
  too_fast: 429,
  closed: 503,
};

/** "Convene the tribunal": start a live trial, or say why not. */
export async function POST(
  req: Request,
  { params }: RouteContext<"/api/tribunal/[symbol]">,
) {
  // Another site's page mustn't spend a visitor's runs.
  if ((req.headers.get("sec-fetch-site") ?? "same-origin") !== "same-origin")
    return Response.json({ state: "closed" }, { status: 403 });
  try {
    const ticker = normalizeTicker((await params).symbol);
    const db = getAdminClient();
    const visitor = visitorOf(req);
    if (!(await allowRequest(db, "convene", visitor)))
      return Response.json({ state: "too_fast" }, { status: 429 });
    const answer = await convene(ticker, visitor, {
      db,
      launch: getLaunch(),
      limits: getLimits(),
    });
    return Response.json(answer, { status: STATUS[answer.state] });
  } catch (e) {
    if (e instanceof InvalidTickerError)
      return Response.json({ state: "no_such_stock" }, { status: 404 });
    console.error(e);
    return Response.json({ state: "closed" }, { status: 503 });
  }
}
