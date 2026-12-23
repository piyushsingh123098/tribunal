import type { Evidence } from "@/lib/view/report";
import { EvidenceChip } from "./evidence-chip";

/** The chips for a list of citation IDs. */
export function Citations({
  ids,
  evidence,
}: {
  ids: string[];
  evidence: Evidence;
}) {
  return (
    <span className="flex flex-wrap gap-1.5">
      {ids.map((id) => (
        <EvidenceChip key={id} id={id} item={evidence[id]} />
      ))}
    </span>
  );
}

/** An ID, with or without brackets. */
const ID = /(\[(?:NOTE|F|N)\d+\]|\((?:NOTE|F|N)\d+\)|\b(?:NOTE|F|N)\d+\b)/;

/** An agent's sentence, with the IDs in it as chips. */
export function CitedText({
  text,
  evidence,
}: {
  text: string;
  evidence: Evidence;
}) {
  return text.split(ID).map((part, i) => {
    if (i % 2 === 0) return part;
    const id = /\w+/.exec(part)![0];
    return <EvidenceChip key={i} id={id} item={evidence[id]} />;
  });
}
