import { day } from "@/lib/view/format";
import type { VerdictView } from "@/lib/view/report";

/** Why the published stance isn't what the latest run gave. */
export function KeptNote({
  stance,
  kept,
}: {
  stance: VerdictView["stance"];
  kept: NonNullable<VerdictView["kept_stance"]>;
}) {
  return (
    <p className="text-small text-quiet">
      <span className="font-medium text-fg">
        Previous stance kept; the new run leaned {kept.lean}.
      </span>{" "}
      {stance} has stood since {day(kept.since.slice(0, 10))}. One unclear run
      doesn&apos;t change it. If the next one leans to {kept.lean} too, it does.
    </p>
  );
}
