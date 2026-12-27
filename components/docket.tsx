"use client";

import { useState } from "react";
import { flushSync } from "react-dom";
import type { DocketEntry } from "@/lib/view/docket";
import { day, rupees } from "@/lib/view/format";
import { layOut, TILES } from "@/lib/view/tiles";
import { CourtLink } from "./court-link";
import { StanceSeal } from "./stance-seal";
import { Trend } from "./trend";
import { Weights } from "./weights";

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
    <CourtLink
      href={`/stock/${symbol}`}
      title={name}
      opens
      data-case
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
            className={`case-seal shrink-0 ${wide ? "w-28 md:w-36" : "hidden w-24 sm:block"}`}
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
              {verdict.lean && `. Stance kept: this run leaned ${verdict.lean}`}
            </div>
          </>
        ) : (
          <>
            <div className="block text-small text-quiet">Awaiting trial</div>
            <PriceLine price={price} />
          </>
        )}
      </div>
    </CourtLink>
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
      <ul className={TILES}>
        {shown.map((e, i) => (
          <li
            key={e.symbol}
            className={`slides ${spots[i]!.className}`}
            style={{ "--name": `tile-${e.symbol}` } as React.CSSProperties}
          >
            <Tile entry={e} wide={spots[i]!.wide} />
          </li>
        ))}
      </ul>
    </>
  );
}
