import { STATUES } from "@/lib/view/art";
import { day } from "@/lib/view/format";
import type { ReportView } from "@/lib/view/report";
import { CitedText } from "./cited";
import { CourtLink } from "./court-link";
import { KeptNote } from "./kept-note";
import { LensSculpture } from "./sculpture";
import { Seen } from "./seen";
import { StanceSeal } from "./stance-seal";
import { Weights } from "./weights";

const WIDTH = {
  bull: "w-60 md:w-104 -top-48 md:-top-84 right-2",
  bear: "w-32 md:w-56 -top-48 md:-top-80 right-6 md:right-16",
  judge: "w-28 md:w-52 -top-44 md:-top-76 right-8 md:right-20",
};

/** A real report's verdict, under the statue that goes with it. */
export function TodaysCase({ report }: { report: ReportView }) {
  const { verdict, evidence, name, symbol, asOf } = report;
  const statue = STATUES[verdict.stance];
  return (
    <Seen className="relative">
      <LensSculpture
        name={statue}
        sizes="(min-width: 768px) 416px, 240px"
        className={`absolute ${WIDTH[statue]}`}
      />
      <article data-case data-ground="dark" className="card-blue">
        <div className="dots" />
        <div className="flex items-start justify-between gap-6">
          <div>
            <p className="text-small text-quiet">Today&apos;s case</p>
            <h2 className="mt-1 text-title tight">{name}</h2>
            <p className="mt-1 figures text-micro text-quiet">
              NSE: {symbol}, {day(asOf)}
            </p>
          </div>
          <div className="case-seal w-32 shrink-0 md:w-40">
            <StanceSeal
              stance={verdict.stance}
              borderline={verdict.borderline}
              rim={`NSE ${symbol}`}
            />
          </div>
        </div>
        <p className="mt-5 text-body">
          <CitedText text={verdict.summary} evidence={evidence} />
        </p>
        <div className="mt-6">
          <Weights bull={verdict.scores.bull} bear={verdict.scores.bear} />
        </div>
        <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-dotted border-rule pt-4 text-small">
          <div>
            <dt className="text-quiet">The Judge&apos;s own call</dt>
            <dd>{verdict.judge_stance}</dd>
          </div>
          <div>
            <dt className="text-quiet">Confidence</dt>
            <dd className="first-letter:uppercase">{verdict.confidence}</dd>
          </div>
        </dl>
        {verdict.kept_stance ? (
          <div className="mt-4">
            <KeptNote stance={verdict.stance} kept={verdict.kept_stance} />
          </div>
        ) : verdict.judge_stance !== verdict.stance ? (
          <p className="mt-4 text-small text-quiet">
            The two sides&apos; weights don&apos;t back the Judge&apos;s call,
            so the published verdict is Neutral.
          </p>
        ) : null}
        <CourtLink
          href={`/stock/${symbol}`}
          title={name}
          opens
          className="mt-6 block rounded-full bg-white px-5 py-3 text-center text-small font-medium text-ink transition-colors hover:bg-sky"
        >
          Read the whole trial
        </CourtLink>
      </article>
    </Seen>
  );
}
