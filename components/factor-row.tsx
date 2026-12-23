import type { Evidence, Factor } from "@/lib/view/report";
import { Badge, Unverified } from "./badge";
import { Citations, CitedText } from "./cited";

const REBUTTAL = {
  not_answered: "Not answered by the other side",
  failed: "The rebuttal failed",
  weakened: "The rebuttal weakened it",
} as const;

/** One factor that decided the verdict, and what the other side made of it. */
export function FactorRow({
  factor,
  evidence,
  on = true,
  onToggle,
}: {
  factor: Factor;
  evidence: Evidence;
  /** Is it on the scales? */
  on?: boolean;
  onToggle?: () => void;
}) {
  const bull = factor.favours === "bull";
  const side = bull ? "Bull" : "Bear";
  return (
    <article className="grid gap-x-8 gap-y-5 card md:grid-cols-[6rem_1fr]">
      <div className="flex items-start justify-between md:block">
        <p className={bull ? "text-bull-text" : "text-bear-text"}>
          <span
            className={`block text-display tight text-fg tabular-nums transition-opacity duration-500 ${on ? "" : "opacity-25"}`}
          >
            {factor.weight}
          </span>
          <span className="text-small">
            for the {side}
            <span className="sr-only">, weight {factor.weight} of 3</span>
          </span>
        </p>
        {onToggle && (
          <button
            type="button"
            role="switch"
            aria-checked={on}
            aria-label={`Count this factor for the ${side}`}
            onClick={onToggle}
            className={`mt-3 flex h-7 w-12 items-center rounded-full border border-ink p-1 transition-colors duration-300 ${on ? (bull ? "bg-bull" : "bg-bear") : "bg-paper"}`}
          >
            <span
              className={`size-4.5 rounded-full border border-ink bg-white transition-transform duration-300 ${on ? "translate-x-5" : ""}`}
            />
          </button>
        )}
      </div>
      <div
        className={`transition-opacity duration-500 ${on ? "" : "opacity-60"}`}
      >
        <p className="max-w-prose text-lead">
          <CitedText text={factor.factor} evidence={evidence} />
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <Citations ids={factor.evidence} evidence={evidence} />
          {!factor.counts && <Badge>Price moves only, so no weight</Badge>}
          {factor.unverified && <Unverified />}
        </div>
        <div className="mt-5 border-t border-rule pt-4 text-small">
          <p className="font-medium">{REBUTTAL[factor.rebuttal_effect]}</p>
          <p className="mt-1 max-w-prose text-quiet">
            <CitedText text={factor.why_it_stands} evidence={evidence} />
          </p>
        </div>
      </div>
    </article>
  );
}
