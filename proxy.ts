import { NextResponse, type NextRequest } from "next/server";
import { normalizeTicker } from "@/lib/data/ticker";

export const config = {
  matcher: ["/stock/:symbol", "/stock/:symbol/opengraph-image"],
};

/** A symbol that can't exist gets a real 404. Unknown but possible ones don't. */
export function proxy(request: NextRequest) {
  const symbol = request.nextUrl.pathname.split("/")[2] ?? "";
  try {
    normalizeTicker(decodeURIComponent(symbol));
    return NextResponse.next();
  } catch {
    return NextResponse.rewrite(new URL("/not-a-symbol", request.url));
  }
}
