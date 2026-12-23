import Link from "next/link";
import { Suspense } from "react";
import { SHOWCASE_SYMBOLS } from "@/lib/data/showcase";
import { loadDocket } from "@/lib/view/docket";
import { Search, type Listing } from "./search";

const NO_NAMES: Listing[] = SHOWCASE_SYMBOLS.map((s) => ({
  symbol: s,
  name: s,
}));

async function DocketSearch() {
  const docket = await loadDocket();
  return (
    <Search
      stocks={
        docket?.entries.map((e) => ({
          symbol: e.symbol,
          name: e.name,
          stance: e.verdict?.stance,
        })) ?? NO_NAMES
      }
    />
  );
}

/** Sits on the hero's dark top. */
export function SiteHeader() {
  return (
    <div
      data-ground="dark"
      className="relative z-10 mx-auto flex max-w-7xl items-center justify-between px-4 pt-5 md:px-8"
    >
      <Link href="/" className="py-2 text-lead tight">
        Tribunal
      </Link>
      <nav aria-label="Site" className="flex items-center gap-1 text-small">
        <Link
          href="/#docket"
          className="rounded-full px-3 py-2.5 transition-colors hover:bg-white/15"
        >
          Docket
        </Link>
        <Link
          href="/method"
          className="mr-2 rounded-full px-3 py-2.5 transition-colors hover:bg-white/15"
        >
          Method
        </Link>
        <Suspense fallback={<Search stocks={NO_NAMES} />}>
          <DocketSearch />
        </Suspense>
      </nav>
    </div>
  );
}
