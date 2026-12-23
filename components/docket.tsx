"use client";

import Link from "next/link";
import { useState } from "react";
import { flushSync } from "react-dom";
import type { DocketEntry } from "@/lib/view/docket";
import { day, rupees } from "@/lib/view/format";
import { StanceSeal } from "./stance-seal";
import { Trend } from "./trend";
import { Weights } from "./weights";

/** Tile widths in sixths of the row on desktop, repeating. */
const PATTERN = [3, 3, 2, 2, 2, 4, 2, 2, 2, 2, 2, 4, 2, 2, 2];
const WIDE: Record<number, string> = {
  2: "lg:col-span-2",
  3: "lg:col-span-3",
  4: "lg:col-span-4",
  6: "lg:col-span-6",
};

/** Widths for this many tiles, stretching the last ones so no row has a hole. */
function layOut(count: number) {
  const widths = Array.from(
    { length: count },
    (_, i) => PATTERN[i % PATTERN.length]!,
  );
  const used = widths.reduce((sum, w) => sum + w, 0) % 6;
  if (used) widths[count - 1] = widths[count - 1]! + 6 - used;
  // Two columns on phones: wide tiles take both, and so does one left alone.
  let half = false;
  return widths.map((w, i) => {
    const next = widths[i + 1];
    const alone = !half && (next === undefined || next > 2);
    const full = w > 2 || alone;
    half = full ? false : !half;
    return {
      wide: w > 2,
      className: `${full ? "col-span-2" : ""} ${WIDE[w] ?? "lg:col-span-6"}`,
    };
  });
}

const FILTERS = [
  "All",
  "Favourable",
  "Neutral",
  "Cautious",
  "Awaiting trial",
] as const;
type Filter = (typeof FILTERS)[number];

const passes = (e: DocketEntry, f: Filter) =>
  f === "All" || (e.verdict?.stance ?? "Awaiting trial") === f;

function PriceLine({ price }: { price: DocketEntry["price"] }) {
  if (!price) return <p className="text-small text-quiet">No price yet</p>;
  return (
    <p className="text-small tabular-nums">
      {rupees(price.now)}{" "}
      {price.change !== null && (
        <span className="text-quiet">
          {price.change < 0 ? "−" : "+"}
          {Math.abs(price.change * 100).toFixed(1)}%
        </span>
      )}
    </p>
  );
}

function Tile({ entry, wide }: { entry: DocketEntry; wide: boolean }) {
  const { symbol, name, price, trend, verdict } = entry;
  const ground = wide && verdict ? "dark" : "light";
  const skin = !verdict
    ? "border border-dashed border-ink/25 hover:border-ink"
    : wide
      ? "card-blue"
      : "bg-white";
  return (
    <Link
      href={`/stock/${symbol}`}
      data-ground={ground}
      className={`group relative isolate flex h-full min-h-60 flex-col overflow-hidden rounded-lg p-4 text-fg transition-[translate,border-color] duration-300 hover:-translate-y-1 md:p-6 ${skin}`}
    >
      {wide && verdict && <div className="dots" />}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="figures text-micro text-quiet">{symbol}</div>
          <div
            className={`mt-1 block tight ${wide ? "text-title" : "text-lead"}`}
          >
            {name}
          </div>
        </div>
        {verdict && (
          <div
            className={`shrink-0 ${wide ? "w-28 md:w-36" : "hidden w-24 sm:block"}`}
          >
            <StanceSeal
              stance={verdict.stance}
              borderline={verdict.borderline}
              rim={`NSE ${symbol}`}
              solid={ground === "light"}
            />
          </div>
        )}
      </div>
      {verdict && !wide && (
        <div className="mt-2 font-display text-title sm:hidden">
          {verdict.stance}
        </div>
      )}
      <Trend
        values={trend}
        className={`-mx-4 mt-auto mb-4 w-[calc(100%+2rem)] pt-4 transition-[height] duration-500 md:-mx-6 md:w-[calc(100%+3rem)] ${wide ? "h-28 group-hover:h-32" : "h-20 group-hover:h-24"} ${ground === "dark" ? "text-sky" : "text-royal"}`}
      />
      <div>
        {verdict ? (
          <>
            <Weights bull={verdict.bull} bear={verdict.bear} />
            <div className="mt-1 block text-micro text-quiet">
              Data from {day(verdict.asOf)}
            </div>
          </>
        ) : (
          <>
            <div className="block text-small text-quiet">Awaiting trial</div>
            <PriceLine price={price} />
          </>
        )}
      </div>
    </Link>
  );
}

/** Every showcase stock as a tile. Filtering slides the tiles to their new places. */
export function Docket({ entries }: { entries: DocketEntry[] }) {
  const [filter, setFilter] = useState<Filter>("All");
  const shown = entries.filter((e) => passes(e, filter));
  const spots = layOut(shown.length);
  const pick = (f: Filter) => {
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (still || !document.startViewTransition) return setFilter(f);
    document.startViewTransition(() => flushSync(() => setFilter(f)));
  };
  return (
    <>
      <div role="group" aria-label="Show" className="mb-6 flex flex-wrap gap-2">
        {FILTERS.map((f) => {
          const count = entries.filter((e) => passes(e, f)).length;
          return (
            <button
              key={f}
              type="button"
              disabled={!count}
              aria-pressed={f === filter}
              onClick={() => pick(f)}
              className={`rounded-full border px-4 py-2 text-small transition-colors disabled:cursor-default disabled:border-dashed disabled:text-quiet ${f === filter ? "border-ink bg-ink text-white" : "border-rule bg-white enabled:hover:border-ink"}`}
            >
              {f} <span className="tabular-nums opacity-80">{count}</span>
            </button>
          );
        })}
      </div>
      <ul className="grid grid-flow-dense grid-cols-2 gap-3 md:gap-4 lg:grid-cols-6">
        {shown.map((e, i) => (
          <li
            key={e.symbol}
            className={spots[i]!.className}
            style={{ viewTransitionName: `tile-${e.symbol}` }}
          >
            <Tile entry={e} wide={spots[i]!.wide} />
          </li>
        ))}
      </ul>
    </>
  );
}
