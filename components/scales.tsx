"use client";

import { useState } from "react";
import type { Stance } from "@/lib/agents/schemas";
import type { Evidence, Factor } from "@/lib/view/report";
import { FactorRow } from "./factor-row";

const ARM = 104;

/** One pan: a block for each point of weight. */
function Pan({
  x,
  tilt,
  weight,
  fill,
}: {
  x: number;
  tilt: number;
  weight: number;
  fill: string;
}) {
  return (
    <g style={{ transform: `translate(${x}px, 0px)` }}>
      {/* Turned back by as much as the beam, so the pan hangs straight. */}
      <g
        className="transition-transform duration-1000 ease-settle"
        style={{ transform: `rotate(${-tilt}deg)` }}
      >
        <path
          d="M0 0 L-34 92 M0 0 L34 92"
          stroke="currentColor"
          strokeWidth="1"
          fill="none"
        />
        {Array.from({ length: 9 }, (_, i) => (
          <rect
            key={i}
            x={-24 + (i % 3) * 16.5}
            y={78 - Math.floor(i / 3) * 14}
            width="15"
            height="12.5"
            rx="2"
            fill={fill}
            stroke="#070b17"
            strokeWidth="0.75"
            className="transition-[opacity,translate] duration-500"
            style={{
              opacity: i < weight ? 1 : 0,
              translate: i < weight ? "0 0" : "0 -26px",
              transitionDelay: `${i * 40}ms`,
            }}
          />
        ))}
        <path
          d="M-40 92 H40 Q30 110 0 110 Q-30 110 -40 92 Z"
          fill="currentColor"
        />
      </g>
    </g>
  );
}

export function Balance({ bull, bear }: { bull: number; bear: number }) {
  const tilt = Math.max(-16, Math.min(16, (bear - bull) * 4));
  return (
    <svg
      viewBox="0 0 320 300"
      role="img"
      aria-label={`Scales: Bull ${bull}, Bear ${bear}`}
      className="w-full overflow-visible text-ink"
    >
      <path d="M156 48 h8 l5 208 h-18 Z" fill="currentColor" />
      <path
        d="M112 270 h96 v10 h-96 Z M124 256 h72 v10 h-72 Z"
        fill="currentColor"
      />
      <g style={{ transform: "translate(160px, 52px)" }}>
        <g
          className="transition-transform duration-1000 ease-settle"
          style={{ transform: `rotate(${tilt}deg)` }}
        >
          <path
            d={`M${-ARM} 0 Q${-ARM / 2} -9 0 -5 Q${ARM / 2} -9 ${ARM} 0 Q${ARM / 2} 3 0 6 Q${-ARM / 2} 3 ${-ARM} 0 Z`}
            fill="currentColor"
          />
          <Pan x={-ARM} tilt={tilt} weight={bull} fill="#d4f33a" />
          <Pan x={ARM} tilt={tilt} weight={bear} fill="#8e2b2b" />
        </g>
        <circle r="11" fill="#c9a45c" stroke="currentColor" strokeWidth="2.5" />
      </g>
    </svg>
  );
}

export const stanceFor = (lead: number, threshold: number): Stance =>
  lead >= threshold
    ? "Favourable"
    : lead <= -threshold
      ? "Cautious"
      : "Neutral";

/**
 * The factors on a pair of scales. Taking one off shows how much the weights
 * depend on it; the published verdict doesn't move.
 */
export function Scales({
  factors,
  threshold,
  evidence,
}: {
  factors: Factor[];
  /** The lead that makes a stance. */
  threshold: number;
  evidence: Evidence;
}) {
  const [off, setOff] = useState<ReadonlySet<number>>(new Set());
  const total = (side: "bull" | "bear") =>
    factors.reduce(
      (sum, f, i) =>
        f.favours === side && f.counts && !off.has(i) ? sum + f.weight : sum,
      0,
    );
  const bull = total("bull");
  const bear = total("bear");
  const lead = Math.abs(bull - bear);
  const stance = stanceFor(bull - bear, threshold);
  const toggle = (i: number) =>
    setOff((was) => {
      const next = new Set(was);
      if (!next.delete(i)) next.add(i);
      return next;
    });

  return (
    <div className="grid gap-4 lg:grid-cols-[22rem_1fr]">
      <div className="flex flex-col card lg:sticky lg:top-20 lg:self-start">
        <Balance bull={bull} bear={bear} />
        <div className="mt-4 flex items-end justify-between">
          <p className="text-small text-bull-text">
            Bull
            <span className="block text-head tight text-fg tabular-nums">
              {bull}
            </span>
          </p>
          <p className="text-right text-small text-bear-text">
            Bear
            <span className="block text-head tight text-fg tabular-nums">
              {bear}
            </span>
          </p>
        </div>
        <div aria-live="polite" className="mt-4 border-t border-rule pt-4">
          <p className="text-body font-medium">
            {off.size ? "Your what-if: the" : "The"} weights give {stance}
          </p>
          <p className="mt-1 text-small text-quiet">
            {lead === 0
              ? "The two sides are level."
              : `The ${bull > bear ? "Bull" : "Bear"} leads by ${lead}.`}{" "}
            A stance needs a lead of {threshold}.
          </p>
          <button
            type="button"
            onClick={() => setOff(new Set())}
            className={`mt-4 rounded-full border border-rule px-4 py-2 text-small transition-colors hover:border-fg ${off.size ? "" : "invisible"}`}
          >
            Put everything back
          </button>
        </div>
      </div>
      <div className="grid gap-4">
        {factors.map((f, i) => (
          <FactorRow
            key={f.factor}
            factor={f}
            evidence={evidence}
            on={f.counts && !off.has(i)}
            onToggle={f.counts ? () => toggle(i) : undefined}
          />
        ))}
        <p className="px-1 text-small text-quiet">
          Take a factor off the scales to see how much rests on it. This changes
          only your view, not the published verdict.
        </p>
      </div>
    </div>
  );
}
