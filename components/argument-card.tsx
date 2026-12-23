import type { Opening } from "@/lib/agents/schemas";
import type { Evidence, Side } from "@/lib/view/report";
import { Badge, Unverified } from "./badge";
import { Citations, CitedText } from "./cited";

/** One argument, with how strong its own side says it is. */
export function ArgumentCard({
  side,
  number,
  argument,
  evidence,
}: {
  side: Side;
  number: number;
  argument: Opening["arguments"][number];
  evidence: Evidence;
}) {
  const { point, strength, unverified, market_context } = argument;
  return (
    <article className="grid grid-cols-[2rem_1fr] border-t border-rule py-5">
      <p className="text-small text-quiet tabular-nums">{number}</p>
      <div>
        <p className="max-w-prose text-body">
          <CitedText text={point} evidence={evidence} />
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
          <Citations ids={argument.evidence} evidence={evidence} />
          <span
            role="img"
            aria-label={`Strength ${strength} of 5`}
            className="flex items-end gap-0.5"
          >
            {[1, 2, 3, 4, 5].map((n) => (
              <span
                key={n}
                className={`h-4 w-1 ${n > strength ? "bg-fg/20" : side === "bull" ? "bg-bull" : "bg-bear-fill"}`}
              />
            ))}
          </span>
          {market_context && <Badge>Market context</Badge>}
          {unverified && <Unverified />}
        </div>
      </div>
    </article>
  );
}
