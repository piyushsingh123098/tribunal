"use client";

import { useState, type KeyboardEvent, type ReactNode } from "react";
import { day, rupees } from "@/lib/view/format";
import type { PriceView } from "@/lib/view/report";

type Levels = PriceView["levels"];

/** Percent from the top for a price, with room above and below. */
function scaleOf(values: number[]) {
  const low = Math.min(...values);
  const span = Math.max(...values) - low || 1;
  return (v: number) => 90 - ((v - low) / span) * 76;
}

/** Dashed lines for the year's high and low and the 200-day average. */
function LevelLines({
  levels,
  y,
}: {
  levels: Levels;
  y: (v: number) => number;
}) {
  const [high, average, low] = levels;
  const touches = (o?: Levels[number]) =>
    !!o && !!average && Math.abs(y(o.value) - y(average.value)) < 12;
  // The average gives way when its label would touch another.
  const shown = levels.filter(
    (l) =>
      levels.length < 3 || l !== average || !(touches(high) || touches(low)),
  );
  return shown.map((l) => (
    <div
      key={l.label}
      className="absolute inset-x-0 border-t border-dashed border-rule"
      style={{ top: `${y(l.value)}%` }}
    >
      <p className="absolute left-full w-24 -translate-y-1/2 pl-3 text-micro text-quiet">
        {l.label}
        <span className="block text-fg tabular-nums">{rupees(l.value)}</span>
      </p>
    </div>
  ));
}

/** The white card beside the chosen point. */
function Tip({
  x,
  y,
  label,
  value,
  now,
}: {
  x: number;
  y: number;
  label: string;
  value: number;
  /** Today's price, unless the point is today. */
  now?: number;
}) {
  return (
    <div
      data-ground="light"
      className={`pointer-events-none absolute z-10 w-max rounded-md bg-white px-3 py-2 ${y > 55 ? "-translate-y-[calc(100%+18px)]" : "translate-y-5"} ${x > 50 ? "-translate-x-full" : ""}`}
      style={{ left: `${x}%`, top: `${y}%` }}
    >
      <p className="text-micro text-quiet">{label}</p>
      <p className="text-small font-medium tabular-nums">{rupees(value)}</p>
      {now !== undefined && (
        <p className="text-micro text-quiet tabular-nums">
          {since(value, now)}
        </p>
      )}
    </div>
  );
}

function since(then: number, now: number) {
  const change = (now / then - 1) * 100;
  return `${change < 0 ? "Down" : "Up"} ${Math.abs(change).toFixed(1)}% since`;
}

const Caption = ({ children }: { children: ReactNode }) => (
  <figcaption className="mt-3 text-micro text-quiet">{children}</figcaption>
);

const MONTH = new Intl.DateTimeFormat("en-GB", {
  month: "short",
  year: "2-digit",
  timeZone: "UTC",
});

/** A year of real daily closes. Drag, or use the arrow keys, to read any day. */
function YearChart({ price }: { price: PriceView }) {
  const { closes, levels, now } = price;
  const last = closes.length - 1;
  const [active, setActive] = useState(last);
  const times = closes.map((c) => Date.parse(c.date));
  const start = times[0]!;
  const span = times[last]! - start || 1;
  const x = (i: number) => ((times[i]! - start) / span) * 100;
  const y = scaleOf(
    [...closes, ...levels].map((p) => ("close" in p ? p.close : p.value)),
  );
  const line = closes
    .map(
      (c, i) => `${i ? "L" : "M"}${x(i).toFixed(2)} ${y(c.close).toFixed(2)}`,
    )
    .join(" ");
  // The first trading day of every third month.
  const ticks = closes
    .flatMap((c, i) =>
      i && c.date.slice(0, 7) !== closes[i - 1]!.date.slice(0, 7) ? [i] : [],
    )
    .filter((i, n) => n % 3 === 0 && x(i) < 90);

  const pick = (clientX: number, box: DOMRect) => {
    const at = start + ((clientX - box.left) / box.width) * span;
    let nearest = 0;
    times.forEach((t, i) => {
      if (Math.abs(t - at) < Math.abs(times[nearest]! - at)) nearest = i;
    });
    setActive(nearest);
  };
  const onKeyDown = (e: KeyboardEvent) => {
    const to = {
      ArrowLeft: active - 1,
      ArrowDown: active - 1,
      ArrowRight: active + 1,
      ArrowUp: active + 1,
      PageDown: active - 21, // about a month of trading
      PageUp: active + 21,
      Home: 0,
      End: last,
    }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    setActive(Math.min(last, Math.max(0, to)));
  };
  const point = closes[active]!;
  const at = { x: x(active), y: y(point.close) };

  return (
    <figure>
      <div
        role="slider"
        tabIndex={0}
        aria-label="Price on a day in the last year"
        aria-valuemin={0}
        aria-valuemax={last}
        aria-valuenow={active}
        aria-valuetext={`${day(point.date)}: ${rupees(point.close)}${active < last ? `. ${since(point.close, now)}` : ""}`}
        onKeyDown={onKeyDown}
        onPointerDown={(e) =>
          pick(e.clientX, e.currentTarget.getBoundingClientRect())
        }
        onPointerMove={(e) =>
          pick(e.clientX, e.currentTarget.getBoundingClientRect())
        }
        className="relative mr-24 h-56 cursor-crosshair touch-pan-y rounded-sm md:h-64"
      >
        <LevelLines levels={levels} y={y} />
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
            d={`${line} L100 100 L0 100 Z`}
            fill="url(#price-fill)"
            className="wipe"
          />
          <path
            d={line}
            fill="none"
            stroke="#fff"
            strokeWidth="2"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
            className="wipe"
          />
        </svg>
        <span
          aria-hidden
          className="absolute bottom-0 w-px bg-fg/60"
          style={{ left: `${at.x}%`, top: `${at.y}%` }}
        />
        <span
          aria-hidden
          className="absolute size-3.5 -translate-1/2 rounded-full bg-white ring-6 ring-white/25"
          style={{ left: `${at.x}%`, top: `${at.y}%` }}
        />
        {active < last && (
          <Tip {...at} label={day(point.date)} value={point.close} now={now} />
        )}
      </div>
      <div
        aria-hidden
        className="relative mt-3 mr-24 h-4 text-micro text-quiet"
      >
        {ticks.map((i) => (
          <span
            key={i}
            className="absolute -translate-x-1/2 whitespace-nowrap"
            style={{ left: `${Math.max(4, x(i))}%` }}
          >
            {MONTH.format(times[i])}
          </span>
        ))}
      </div>
      <Caption>
        Daily closing prices from Yahoo Finance, {day(closes[0]!.date)} to{" "}
        {day(closes[last]!.date)}.
      </Caption>
    </figure>
  );
}

/** Today's price and up to three earlier ones: dots, since the days between aren't known. */
function DotChart({ price }: { price: PriceView }) {
  const { trail, levels, now } = price;
  const [active, setActive] = useState(trail.length - 1);
  const y = scaleOf([...trail, ...levels].map((p) => p.value));
  const start = trail[0]!.at;
  const x = (at: number) => ((at - start) / (1 - start)) * 100;
  const point = trail[active]!;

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
        <LevelLines levels={levels} y={y} />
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
              className={`rounded-full bg-white transition-all duration-300 ${i === active ? "size-3.5 ring-6 ring-white/25" : "size-2.5"}`}
            />
          </button>
        ))}
        <Tip
          x={x(point.at)}
          y={y(point.value)}
          label={point.label}
          value={point.value}
          now={active < trail.length - 1 ? now : undefined}
        />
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
      <Caption>
        Earlier prices are worked out from the stored returns. Daily prices
        aren&apos;t stored for this stock yet.
      </Caption>
    </figure>
  );
}

export function PriceChart({ price }: { price: PriceView }) {
  if (price.closes.length > 1) return <YearChart price={price} />;
  return price.trail.length > 1 ? <DotChart price={price} /> : null;
}
