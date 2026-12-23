import { day } from "@/lib/view/format";
import type { EvidenceItem, Voice } from "@/lib/view/report";
import { CitedBy } from "./fact-table";

/** The headlines the agents were given. They saw only these words, not the articles. */
export function NewsList({
  news,
  citedBy,
}: {
  news: EvidenceItem[];
  citedBy?: Record<string, Voice[]>;
}) {
  if (!news.length)
    return <p className="card text-body text-quiet">No recent headlines.</p>;
  return (
    <ol className="card">
      {news.map((n) => (
        <li
          key={n.id}
          id={`ev-${n.id}`}
          className="grid evidence-row grid-cols-[3rem_1fr] border-t border-rule py-4 first:border-t-0"
        >
          <span className="figures text-micro/6 text-quiet">{n.id}</span>
          <div>
            {n.url ? (
              <a
                href={n.url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-body underline decoration-fg/25 underline-offset-4 transition-colors hover:decoration-fg"
              >
                {n.label}
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
            ) : (
              <span className="text-body">{n.label}</span>
            )}
            <CitedBy voices={citedBy?.[n.id]} />
            <p className="mt-1 text-micro text-quiet">
              {n.source}, {day(n.asOf)}
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}
