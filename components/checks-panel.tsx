import type { CheckNote, CheckStep } from "@/lib/view/checks";
import type { Evidence } from "@/lib/view/report";
import { Badge } from "./badge";
import { CitedText } from "./cited";

const OUTCOME: Record<CheckNote["outcome"], React.ReactNode> = {
  fixed: <Badge>Fixed on the redo</Badge>,
  flagged: <Badge strong>Still flagged</Badge>,
  removed: <Badge strong>Removed</Badge>,
};

/** What code and the checker model caught in each answer, and how it ended. */
export function ChecksPanel({
  steps,
  evidence,
}: {
  steps: CheckStep[];
  evidence: Evidence;
}) {
  return (
    <div className="card">
      {steps.map(({ step, notes }) => {
        const open = notes.filter((n) => n.outcome !== "fixed").length;
        return (
          <details
            key={step}
            open={open > 0}
            className="group border-t border-rule first:border-t-0"
          >
            <summary className="flex list-none items-center justify-between gap-4 py-4 text-body font-medium [&::-webkit-details-marker]:hidden">
              {step}
              <span className="flex items-center gap-3 text-small font-normal text-quiet">
                {notes.length ? `${notes.length} caught` : "Nothing caught"}
                <span
                  aria-hidden
                  className="size-2 rotate-45 border-r border-b border-fg transition-transform group-open:-rotate-135"
                />
              </span>
            </summary>
            <div className="space-y-4 pb-5 text-small">
              {notes.map((n, i) => (
                <div
                  key={i}
                  className="flex flex-col items-start gap-2 md:flex-row md:justify-between md:gap-6"
                >
                  <p className="max-w-prose text-quiet">
                    <CitedText text={n.text} evidence={evidence} />
                  </p>
                  <span className="shrink-0">{OUTCOME[n.outcome]}</span>
                </div>
              ))}
              {!notes.length && (
                <p className="text-quiet">Every check passed first time.</p>
              )}
            </div>
          </details>
        );
      })}
    </div>
  );
}
