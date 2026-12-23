import { InvalidTickerError } from "@/lib/data/errors";
import { normalizeTicker } from "@/lib/data/ticker";
import { getAdminClient } from "@/lib/db/server";
import { getSupabaseAdminEnv } from "@/lib/env";
import { getLiveEnv } from "@/lib/env.live";
import { convene, visitorHash, type Convened } from "@/lib/live/claim";
import { getLaunch } from "@/lib/live/launch";

/** Set by Vercel, which overwrites what a visitor sends. */
const addressOf = (req: Request) =>
  req.headers.get("x-real-ip") ??
  req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
  "unknown";

const STATUS: Record<Convened["state"], number> = {
  started: 202,
  joined: 200,
  cached: 200,
  busy: 409,
  visitor_limit: 429,
  day_limit: 429,
  no_such_stock: 404,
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
    const env = getLiveEnv();
    const key = getSupabaseAdminEnv().SUPABASE_SECRET_KEY;
    const answer = await convene(ticker, visitorHash(addressOf(req), key), {
      db: getAdminClient(),
      launch: getLaunch(),
      limits: {
        perDay: env.LIVE_RUNS_PER_DAY,
        perVisitor: env.LIVE_RUNS_PER_VISITOR,
      },
    });
    return Response.json(answer, { status: STATUS[answer.state] });
  } catch (e) {
    if (e instanceof InvalidTickerError)
      return Response.json({ state: "no_such_stock" }, { status: 404 });
    console.error(e);
    return Response.json({ state: "closed" }, { status: 503 });
  }
}
