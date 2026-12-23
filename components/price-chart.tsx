"use client";

import { useState } from "react";
import { rupees } from "@/lib/view/format";
import type { PriceView } from "@/lib/view/report";

/**
 * Today's price and up to three earlier ones, worked out from the stored
 * returns. Straight lines on purpose: nothing is known between the points.
 */
export function PriceChart({ price }: { price: PriceView }) {
  const { trail, levels, now } = price;
  const [active, setActive] = useState(trail.length - 1);
  const values = [...trail, ...levels].map((p) => p.value);
  const low = Math.min(...values);
  const span = Math.max(...values) - low || 1;
  /** Percent from the top, with room above and below. */
  const y = (v: number) => 90 - ((v - low) / span) * 76;
  const start = trail[0]!.at;
  const x = (at: number) =>
    trail.length > 1 ? ((at - start) / (1 - start)) * 100 : 100;
  const line = trail
    .map((p, i) => `${i ? "L" : "M"}${x(p.at)} ${y(p.value)}`)
    .join(" ");

  // Labels for the level lines, dropping any that would touch.
  const labels = levels.filter(
    (l, i) =>
      !levels.some(
        (o, k) =>
          k !== i &&
          k !== 1 &&
          i === 1 &&
          Math.abs(y(o.value) - y(l.value)) < 12,
      ),
  );
  const point = trail[active]!;
  const change = (now / point.value - 1) * 100;

  return (
    <figure>
      <div
        className="relative mr-24 h-56 touch-pan-y md:h-64"
        onPointerMove={(e) => {
          const box = e.currentTarget.getBoundingClientRect();
          const at = ((e.clientX - box.left) / box.width) * 100;
          const gaps = trail.map((p) => Math.abs(x(p.at) - at));
          setActive(gaps.indexOf(Math.min(...gaps)));
        }}
      >
        {labels.map((l) => (
          <div
            key={l.label}
            className="absolute inset-x-0 border-t border-dashed border-rule"
            style={{ top: `${y(l.value)}%` }}
          >
            <p className="absolute left-full w-24 -translate-y-1/2 pl-3 text-micro text-quiet">
              {l.label}
              <span className="block text-fg tabular-nums">
                {rupees(l.value)}
              </span>
            </p>
          </div>
        ))}
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden
          className="absolute inset-0 size-full overflow-visible"
        >
          <defs>
            <linearGradient id="price-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#8dbbf8" stopOpacity="0.55" />
              <stop offset="1" stopColor="#8dbbf8" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path
            d={`${line} L100 100 L${x(start)} 100 Z`}
            fill="url(#price-fill)"
            className="wipe"
          />
          <path
            d={line}
            fill="none"
            stroke="#fff"
            strokeWidth="2"
            vectorEffect="non-scaling-stroke"
            className="wipe"
          />
        </svg>
        <span
          aria-hidden
          className="absolute bottom-0 w-px bg-fg/60 transition-[left,top] duration-300"
          style={{ left: `${x(point.at)}%`, top: `${y(point.value)}%` }}
        />
        {trail.map((p, i) => (
          <button
            key={p.label}
            type="button"
            aria-label={`${p.label}: ${rupees(p.value)}`}
            aria-pressed={i === active}
            onClick={() => setActive(i)}
            onFocus={() => setActive(i)}
            className="absolute grid size-8 -translate-1/2 place-items-center rounded-full"
            style={{ left: `${x(p.at)}%`, top: `${y(p.value)}%` }}
          >
            <span
              className={`rounded-full bg-white transition-all duration-300 ${i === active ? "size-3.5 ring-6 ring-white/25" : "size-2"}`}
            />
          </button>
        ))}
        <div
          data-ground="light"
          className={`pointer-events-none absolute z-10 w-max rounded-md bg-white px-3 py-2 transition-[left,top] duration-300 ${y(point.value) > 55 ? "-translate-y-[calc(100%+18px)]" : "translate-y-5"} ${x(point.at) > 50 ? "-translate-x-full" : ""}`}
          style={{ left: `${x(point.at)}%`, top: `${y(point.value)}%` }}
        >
          <p className="text-micro text-quiet">{point.label}</p>
          <p className="text-small font-medium tabular-nums">
            {rupees(point.value)}
          </p>
          {active < trail.length - 1 && (
            <p className="text-micro text-quiet tabular-nums">
              {change < 0 ? "Down" : "Up"} {Math.abs(change).toFixed(1)}% since
            </p>
          )}
        </div>
      </div>
      <div className="relative mt-3 mr-24 h-4 text-micro text-quiet">
        {trail.map((p, i) => (
          <span
            key={p.label}
            className={`absolute whitespace-nowrap ${i === 0 ? "" : i === trail.length - 1 ? "-translate-x-full" : i === trail.length - 2 ? "hidden" : "-translate-x-1/2"}`}
            style={{ left: `${x(p.at)}%` }}
          >
            {p.label}
          </span>
        ))}
      </div>
      <figcaption className="mt-3 text-micro text-quiet">
        Earlier prices are worked out from the stored returns. The line between
        points is only a guide.
      </figcaption>
    </figure>
  );
}
