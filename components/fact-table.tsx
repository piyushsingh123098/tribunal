"use client";

import { useState } from "react";
import { day } from "@/lib/view/format";
import type { EvidenceItem, PackView, Voice } from "@/lib/view/report";

const VOICES = {
  bull: ["Bull", "bg-bull border border-ink/40"],
  bear: ["Bear", "bg-bear"],
  judge: ["Judge", "bg-judge"],
} as const;

/** A dot for each party that cites the item. */
export function CitedBy({ voices }: { voices?: Voice[] }) {
  if (!voices?.length) return null;
  const names = voices.map((v) => VOICES[v][0]).join(", ");
  return (
    <span title={`Cited by: ${names}`} className="ml-2 inline-flex gap-1">
      <span className="sr-only">Cited by: {names}</span>
      {voices.map((v) => (
        <span
          key={v}
          aria-hidden
          className={`size-2 rounded-full ${VOICES[v][1]}`}
        />
      ))}
    </span>
  );
}

export const VoiceKey = () => (
  <p className="flex flex-wrap gap-x-4 gap-y-1 text-small text-quiet">
    Cited by
    {Object.entries(VOICES).map(([v, [name, dot]]) => (
      <span key={v} className="inline-flex items-center gap-1.5">
        <span aria-hidden className={`size-2 rounded-full ${dot}`} />
        {name}
      </span>
    ))}
  </p>
);

function Row({
  item,
  voices,
  dim,
}: {
  item: EvidenceItem;
  voices?: Voice[];
  dim: boolean;
}) {
  return (
    <tr
      id={`ev-${item.id}`}
      className={`evidence-row border-t border-rule transition-opacity duration-500 ${dim ? "opacity-30" : ""}`}
    >
      <th
        scope="row"
        className="w-12 py-3 pr-2 text-left align-baseline figures text-micro font-normal text-quiet"
      >
        {item.id}
      </th>
      <td className="py-3 pr-4 align-baseline text-small">
        {item.label}
        <CitedBy voices={voices} />
        <span className="block text-micro text-quiet">
          {item.source}, {day(item.asOf)}
        </span>
      </td>
      <td className="py-3 text-right align-baseline text-body font-medium whitespace-nowrap tabular-nums">
        {item.value}
      </td>
    </tr>
  );
}

/** Every figure the agents were given, then the notes that came with them. */
export function FactTable({
  groups,
  notes,
  citedBy,
}: {
  groups: PackView["factGroups"];
  notes: EvidenceItem[];
  citedBy?: Record<string, Voice[]>;
}) {
  const [citedOnly, setCitedOnly] = useState(false);
  return (
    <div>
      {citedBy && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <VoiceKey />
          <button
            type="button"
            aria-pressed={citedOnly}
            onClick={() => setCitedOnly((v) => !v)}
            className={`rounded-full border px-4 py-2 text-small transition-colors ${citedOnly ? "border-ink bg-ink text-white" : "border-rule bg-white hover:border-fg"}`}
          >
            Highlight what was used
          </button>
        </div>
      )}
      <div className="gap-x-4 md:columns-2">
        {groups.map(({ group, items }) => (
          <div key={group} className="mb-4 break-inside-avoid card">
            <table className="w-full border-collapse">
              <caption className="pb-4 text-left text-lead tight">
                {group}
              </caption>
              <tbody>
                {items.map((item) => (
                  <Row
                    key={item.id}
                    item={item}
                    voices={citedBy?.[item.id]}
                    dim={citedOnly && !citedBy?.[item.id]}
                  />
                ))}
              </tbody>
            </table>
          </div>
        ))}
        {notes.length > 0 && (
          <section className="mb-4 break-inside-avoid card">
            <h3 className="pb-4 text-lead tight">Notes on the data</h3>
            {notes.map((n) => (
              <p
                key={n.id}
                id={`ev-${n.id}`}
                className="evidence-row border-t border-rule py-3 text-small"
              >
                <span className="mr-3 figures text-micro text-quiet">
                  {n.id}
                </span>
                {n.label}
                <CitedBy voices={citedBy?.[n.id]} />
              </p>
            ))}
          </section>
        )}
      </div>
    </div>
  );
}
