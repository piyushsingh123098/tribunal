import { connection, type NextRequest } from "next/server";
import { asCompanyQuery, symbolOf } from "@/lib/data/ticker";
import { searchNse } from "@/lib/data/yahoo";
import { shortName } from "@/lib/view/format";

export type Match = { symbol: string; name: string };

// Listings hardly change, so Vercel keeps an answer for everyone. (`use cache`
// alone would be forgotten between requests there.)
const KEEP =
  "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800";

/** NSE companies whose name or symbol matches `q`. */
export async function GET(req: NextRequest) {
  await connection();
  const query = asCompanyQuery(req.nextUrl.searchParams.get("q") ?? "");
  if (!query)
    return Response.json({ error: "Not a company name" }, { status: 400 });
  try {
    const matches: Match[] = (await searchNse(query)).map((m) => ({
      symbol: symbolOf(m.ticker),
      name: shortName(m.name),
    }));
    return Response.json(matches, { headers: { "cache-control": KEEP } });
  } catch (e) {
    console.error(e);
    return Response.json(
      { error: "unavailable" },
      { status: 503, headers: { "cache-control": "no-store" } },
    );
  }
}
