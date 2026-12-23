import type { ReportView } from "@/lib/view/report";
import { Odometer } from "./odometer";
import { Seen } from "./seen";

/** Strands of light across the corner of a blue card. */
const Strands = () => (
  <svg
    aria-hidden
    viewBox="0 0 300 300"
    className="drift absolute -top-10 -right-24 -z-10 size-96 text-sky"
  >
    {Array.from({ length: 11 }, (_, i) => (
      <path
        key={i}
        d={`M${150 + i * 5} -20 C ${70 + i * 9} 90, ${150 + i * 3} 190, ${320} ${190 + i * 13}`}
        fill="none"
        stroke="currentColor"
        strokeWidth={i % 3 ? 0.6 : 1.4}
        opacity={0.25 + (i % 4) * 0.15}
      />
    ))}
  </svg>
);

/** How the case ran: time taken, then the stages. */
export function RunCard({
  report: { run, checks, verdict },
}: {
  report: ReportView;
}) {
  const notes = checks.flatMap((c) => c.notes);
  const fixed = notes.filter((n) => n.outcome === "fixed").length;
  const ballots = verdict.votes?.ballots.length ?? 1;
  const stages = [
    ["Opening", "Bull and Bear argue at the same time"],
    ["Rebuttal", "Each answers the other's points"],
    [
      "Verdict",
      ballots > 1 ? `The Judge votes ${ballots} times` : "The Judge votes once",
    ],
    [
      "Checked",
      notes.length
        ? `${notes.length} problems caught, ${fixed} fixed`
        : "No problems found",
    ],
  ];
  const minutes = Math.floor(run.seconds / 60);
  return (
    <Seen>
      <div className="card-blue flex min-h-full flex-col" data-ground="dark">
        <div className="dots" />
        <Strands />
        <p className="text-small text-quiet">From data to verdict</p>
        <p className="mt-2 text-display tight">
          <Odometer value={String(minutes)} />
          <span className="text-title"> min&nbsp; </span>
          <Odometer value={String(run.seconds % 60)} />
          <span className="text-title"> s</span>
        </p>
        <ol className="mt-12">
          {stages.map(([name, what], i) => (
            <li
              key={name}
              className="relative pb-6 pl-7 not-last:before:absolute not-last:before:top-3 not-last:before:bottom-0 not-last:before:left-1 not-last:before:border-l not-last:before:border-dotted not-last:before:border-fg/60 last:pb-0"
            >
              <span
                aria-hidden
                className={`absolute top-1.5 left-0 size-2.25 rounded-full ${i === stages.length - 1 ? "bg-judge ring-4 ring-judge/30" : "bg-white"}`}
              />
              <p className="text-micro text-quiet">{name}</p>
              <p className="text-body">{what}</p>
            </li>
          ))}
        </ol>
        <dl className="mt-10 grid gap-1 border-t border-rule pt-4 text-micro text-quiet">
          <div>
            <dt className="inline">Models: </dt>
            <dd className="inline figures break-words">
              {run.models.map((m) => m.split("/").at(-1)).join(", ")}
            </dd>
          </div>
          <div>
            <dt className="inline">Tokens: </dt>
            <dd className="inline figures">
              {run.tokens.toLocaleString("en-IN")}
            </dd>
          </div>
          <div>
            <dt className="inline">Prompts: </dt>
            <dd className="inline figures">{run.version}</dd>
          </div>
        </dl>
      </div>
    </Seen>
  );
}
