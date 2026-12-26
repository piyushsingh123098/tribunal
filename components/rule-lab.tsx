"use client";

import { useState } from "react";
import type { Stance } from "@/lib/agents/schemas";
import { Balance, MOST, stanceFor } from "./scales";

const CALLS: Stance[] = ["Favourable", "Neutral", "Cautious"];

function Slider({
  label,
  value,
  onChange,
  accent,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
  accent: string;
}) {
  return (
    <label className="block">
      <span className="flex items-baseline justify-between text-small">
        {label}
        <span className="text-title tight tabular-nums">{value}</span>
      </span>
      <input
        type="range"
        min={0}
        max={MOST}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className={`mt-2 h-6 w-full cursor-pointer ${accent}`}
      />
    </label>
  );
}

/** Try the rule that turns weights and the Judge's call into a stance. */
export function RuleLab({
  threshold,
  revote,
}: {
  /** The lead that makes a stance. */
  threshold: number;
  /** Leads that get two more votes. */
  revote: { from: number; to: number };
}) {
  const [bull, setBull] = useState(8);
  const [bear, setBear] = useState(11);
  const [call, setCall] = useState<Stance>("Cautious");
  const lead = Math.abs(bull - bear);
  const weights = stanceFor(bull - bear, threshold);
  const stance = weights === call ? weights : "Neutral";
  const why =
    weights === call
      ? `The weights and the Judge both say ${call}.`
      : `The weights give ${weights} but the Judge says ${call}. Without agreement it is Neutral.`;
  const votes =
    lead < revote.from
      ? "The sides are level, or nearly, so one vote is enough."
      : lead > revote.to
        ? "The lead is clear, so one vote is enough."
        : `A lead of ${lead} leaves room for doubt, so the Judge votes twice more.`;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="grid content-start gap-8 card">
        <Slider
          label="Weight of the Bull's arguments"
          value={bull}
          onChange={setBull}
          accent="accent-bull-text"
        />
        <Slider
          label="Weight of the Bear's arguments"
          value={bear}
          onChange={setBear}
          accent="accent-bear"
        />
        <fieldset>
          <legend className="text-small">The Judge&apos;s own call</legend>
          <div className="mt-3 flex flex-wrap gap-2">
            {CALLS.map((c) => (
              <label
                key={c}
                className="cursor-pointer rounded-full border border-rule px-4 py-2 text-small transition-colors hover:border-ink has-checked:border-ink has-checked:bg-ink has-checked:text-white has-focus-visible:outline-2 has-focus-visible:outline-offset-3 has-focus-visible:outline-ink"
              >
                <input
                  type="radio"
                  name="call"
                  className="sr-only"
                  checked={c === call}
                  onChange={() => setCall(c)}
                />
                {c}
              </label>
            ))}
          </div>
        </fieldset>
      </div>
      <div className="grid items-center gap-6 card sm:grid-cols-2">
        <Balance bull={bull} bear={bear} />
        <div aria-live="polite">
          <p className="text-small text-quiet">This vote says</p>
          <p className="mt-1 font-display text-head">{stance}</p>
          <p className="mt-3 text-small">{why}</p>
          <p className="mt-3 text-small text-quiet">{votes}</p>
        </div>
      </div>
    </div>
  );
}
