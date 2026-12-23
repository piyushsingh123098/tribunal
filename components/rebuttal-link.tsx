import type { Rebuttal } from "@/lib/agents/schemas";
import type { Evidence, Side } from "@/lib/view/report";
import { Unverified } from "./badge";
import { Citations, CitedText } from "./cited";

/** A rebuttal under the argument it answers, joined by a hairline. */
export function RebuttalLink({
  side,
  rebuttal,
  target,
  evidence,
}: {
  /** Who is speaking. */
  side: Side;
  rebuttal: Rebuttal["rebuttals"][number];
  /** The opposing argument's text. */
  target?: string;
  evidence: Evidence;
}) {
  const other = side === "bull" ? "Bear" : "Bull";
  return (
    <article className="border-t border-rule py-5">
      <p className="text-micro text-quiet">
        To the {other}&apos;s point {rebuttal.target_argument + 1}
      </p>
      {target && (
        <p className="mt-1 max-w-prose text-small text-quiet">
          <CitedText text={target} evidence={evidence} />
        </p>
      )}
      <div className="relative mt-3 pl-8 before:absolute before:top-0 before:left-2 before:h-3 before:w-4 before:rounded-bl-md before:border-b before:border-l before:border-fg/50">
        <p className="max-w-prose text-body">
          <CitedText text={rebuttal.counter} evidence={evidence} />
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <Citations ids={rebuttal.evidence} evidence={evidence} />
          {rebuttal.unverified && <Unverified />}
        </div>
      </div>
    </article>
  );
}
