"use client";

import { useState } from "react";
import type { Evidence, Factor, Side, SideView } from "@/lib/view/report";
import { ArgumentCard } from "./argument-card";
import { CitedText } from "./cited";
import { RebuttalLink } from "./rebuttal-link";

type Round = "opening" | "rebuttal";
const NAME = { bull: "The Bull", bear: "The Bear" } as const;

/** Two or more options in a pill, the chosen one filled. */
export function Switch<T extends string>({
  label,
  options,
  value,
  onChange,
  className,
}: {
  label: string;
  options: readonly (readonly [T, string])[];
  value: T;
  onChange: (v: T) => void;
  className?: string;
}) {
  const at = options.findIndex(([v]) => v === value);
  return (
    <div
      role="group"
      aria-label={label}
      className={`relative grid auto-cols-fr grid-flow-col rounded-full border border-rule bg-ink p-1 ${className ?? ""}`}
    >
      <span
        aria-hidden
        className="absolute inset-y-1 left-1 rounded-full bg-white transition-transform duration-500 ease-settle"
        style={{
          width: `calc((100% - 0.5rem) / ${options.length})`,
          transform: `translateX(${at * 100}%)`,
        }}
      />
      {options.map(([v, text]) => (
        <button
          key={v}
          type="button"
          aria-pressed={v === value}
          onClick={() => onChange(v)}
          className={`relative rounded-full px-5 py-2 text-small font-medium transition-colors duration-300 ${v === value ? "text-ink" : "text-fg"}`}
        >
          {text}
        </button>
      ))}
    </div>
  );
}

function Case({
  side,
  round,
  sides,
  factors,
  evidence,
  className,
}: {
  side: Side;
  round: Round;
  sides: Record<Side, SideView>;
  factors: Factor[];
  evidence: Evidence;
  className?: string;
}) {
  const { opening, rebuttal } = sides[side];
  const other = sides[side === "bull" ? "bear" : "bull"].opening;
  return (
    <section
      aria-label={NAME[side]}
      className={`card-blue ${className ?? ""}`}
      data-ground="dark"
    >
      <div
        aria-hidden
        className={`absolute inset-x-0 top-0 h-1.5 ${side === "bull" ? "bg-bull" : "bg-bear-fill"}`}
      />
      <h3
        className={`text-small font-medium ${side === "bull" ? "text-bull-text" : "text-bear-text"}`}
      >
        {NAME[side]}
      </h3>
      <div key={round} className="swap">
        {round === "opening" && opening && (
          <>
            <p className="mt-3 mb-8 max-w-prose text-title tight">
              <CitedText text={opening.thesis} evidence={evidence} />
            </p>
            {opening.arguments.map((a, i) => (
              <ArgumentCard
                key={a.point}
                side={side}
                number={i + 1}
                argument={a}
                evidence={evidence}
                weight={
                  factors.find((f) => f.favours === side && f.argument === i)
                    ?.weight
                }
              />
            ))}
            <div className="border-t border-rule pt-5">
              <p className="text-small font-medium">
                Weakest point of its own case
              </p>
              <p className="mt-1 max-w-prose text-small text-quiet">
                <CitedText
                  text={opening.weakest_point_of_own_case}
                  evidence={evidence}
                />
              </p>
            </div>
          </>
        )}
        {round === "rebuttal" && rebuttal && (
          <div className="mt-3">
            {rebuttal.rebuttals.map((r) => (
              <RebuttalLink
                key={r.counter}
                side={side}
                rebuttal={r}
                target={other?.arguments[r.target_argument]?.point}
                evidence={evidence}
              />
            ))}
            {rebuttal.concessions.length > 0 && (
              <div className="border-t border-rule pt-5">
                <p className="text-small font-medium">What it concedes</p>
                {rebuttal.concessions.map((c) => (
                  <p key={c} className="mt-1 max-w-prose text-small text-quiet">
                    <CitedText text={c} evidence={evidence} />
                  </p>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

/**
 * Bull against Bear: both sides at once on a wide screen, one at a time on a
 * phone. In the rebuttals the two statues close in on each other.
 */
export function Debate({
  sides,
  factors,
  evidence,
  bull,
  bear,
}: {
  sides: Record<Side, SideView>;
  /** The arguments as the Judge weighed them. */
  factors: Factor[];
  evidence: Evidence;
  /** The two sculptures. */
  bull: React.ReactNode;
  bear: React.ReactNode;
}) {
  const [round, setRound] = useState<Round>("opening");
  const [side, setSide] = useState<Side>("bull");
  const closer = round === "rebuttal";
  const statue =
    "absolute bottom-0 transition-[translate,opacity] duration-1000 ease-settle";
  return (
    <div>
      <div aria-hidden className="relative h-56 overflow-hidden md:h-115">
        <div
          className={`${statue} left-0 w-[46%] max-w-52 md:left-[6%] md:max-w-105 ${closer ? "translate-x-[14%]" : ""} ${side === "bear" ? "max-md:opacity-35" : ""}`}
        >
          {/* It faces left in the photo; turn it to face the Bear. */}
          <div className="-scale-x-100">{bull}</div>
        </div>
        <p className="absolute inset-x-0 bottom-6 text-center font-display text-display text-fg md:bottom-16 md:text-colossal">
          v.
        </p>
        <div
          className={`${statue} right-[4%] w-[30%] max-w-30 md:right-[12%] md:max-w-62 ${closer ? "-translate-x-[24%]" : ""} ${side === "bull" ? "max-md:opacity-35" : ""}`}
        >
          {bear}
        </div>
      </div>
      <div className="flex flex-col items-center gap-3 border-t border-rule py-6 md:flex-row md:justify-center">
        <Switch
          label="Round"
          options={[
            ["opening", "Opening"],
            ["rebuttal", "Rebuttal"],
          ]}
          value={round}
          onChange={setRound}
        />
        <Switch
          label="Side"
          options={[
            ["bull", "Bull"],
            ["bear", "Bear"],
          ]}
          value={side}
          onChange={setSide}
          className="md:hidden"
        />
      </div>
      <div className="grid items-start gap-4 md:grid-cols-2">
        {(["bull", "bear"] as const).map((s) => (
          <Case
            key={s}
            side={s}
            round={round}
            sides={sides}
            factors={factors}
            evidence={evidence}
            className={s === side ? "" : "max-md:hidden"}
          />
        ))}
      </div>
    </div>
  );
}
