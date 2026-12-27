import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Ballots } from "@/components/ballots";
import { ChecksPanel } from "@/components/checks-panel";
import { CitedText } from "@/components/cited";
import { Convene } from "@/components/convene";
import { Courtroom } from "@/components/courtroom";
import { ConditionList } from "@/components/condition-list";
import { Debate } from "@/components/debate";
import { FactTable } from "@/components/fact-table";
import { KeptNote } from "@/components/kept-note";
import { NewsList } from "@/components/news-list";
import { Notice } from "@/components/notice";
import { Retry } from "@/components/retry";
import { RunCard } from "@/components/run-card";
import { Scales } from "@/components/scales";
import { Sculpture } from "@/components/sculpture";
import { Section } from "@/components/section";
import { SectionNav } from "@/components/section-nav";
import { Seen } from "@/components/seen";
import { StanceSeal } from "@/components/stance-seal";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { StockSkeleton } from "@/components/skeleton";
import { StockHero } from "@/components/stock-hero";
import { STANCE_LEAD } from "@/lib/agents/reasoning";
import { SHOWCASE_SYMBOLS } from "@/lib/data/showcase";
import { day, weighsAll } from "@/lib/view/format";
import { loadStock } from "@/lib/view/load";
import type { PackView, ReportView } from "@/lib/view/report";

type Props = PageProps<"/stock/[symbol]">;

export const generateStaticParams = () =>
  SHOWCASE_SYMBOLS.map((symbol) => ({ symbol }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const page = await loadStock((await params).symbol);
  if (page.kind === "unknown") return { title: "Not a stock, Tribunal" };
  // Pages without data have nothing to find, and there are endlessly many.
  if (page.kind === "new")
    return {
      title: `${page.symbol}, Tribunal`,
      description: `${page.symbol} hasn't been before this court. Start its first trial and watch a Bull and a Bear argue. Educational research tool, not investment advice.`,
      robots: { index: false },
    };
  if (page.kind === "offline")
    return {
      title: "Records out of reach, Tribunal",
      description:
        "The database didn't answer. It usually comes back within a minute.",
      robots: { index: false },
    };
  const { name, symbol } = page.kind === "report" ? page.report : page.pack;
  return {
    title: `${name} (${symbol}), Tribunal`,
    description:
      page.kind === "report"
        ? `The Tribunal's verdict on ${name}: ${page.report.verdict.stance}${page.report.verdict.borderline ? ", borderline" : ""}. A Bull and a Bear argued over it, with every claim tied to its evidence. Educational research tool, not investment advice.`
        : `The data on ${name} that a Bull, a Bear and a Judge will argue over. Educational research tool, not investment advice.`,
    alternates: { canonical: `/stock/${symbol}` },
  };
}

export default function StockPage({ params }: Props) {
  return (
    <>
      <main>
        <Suspense fallback={<StockSkeleton />}>
          <Stock params={params} />
        </Suspense>
      </main>
      <SiteFooter />
    </>
  );
}

async function Stock({ params }: Pick<Props, "params">) {
  const page = await loadStock((await params).symbol);
  if (page.kind === "unknown") notFound();
  if (page.kind === "offline")
    return (
      <Notice
        header={<SiteHeader />}
        title="The records are out of reach"
        statue="judge"
      >
        <p>
          The database didn&apos;t answer. It usually comes back within a
          minute.
        </p>
        <Retry />
      </Notice>
    );
  const stock =
    page.kind === "report"
      ? page.report
      : page.kind === "data"
        ? page.pack
        : { symbol: page.symbol, name: page.symbol };
  return (
    <Courtroom
      ticker={`${stock.symbol}.NS`}
      symbol={stock.symbol}
      name={stock.name}
      madeAt={page.kind === "report" ? page.madeAt : undefined}
      header={<SiteHeader />}
    >
      {page.kind === "report" ? (
        <Report report={page.report} due={page.due} />
      ) : page.kind === "data" ? (
        <DataOnly pack={page.pack} />
      ) : (
        <NewStock symbol={page.symbol} />
      )}
    </Courtroom>
  );
}

/** A symbol nobody has asked about before. */
function NewStock({ symbol }: { symbol: string }) {
  return (
    <Notice
      header={<SiteHeader />}
      title={<>{symbol} hasn&apos;t been before this court</>}
      statue="judge"
    >
      <p>
        The clerk can fetch its prices, accounts and headlines now, and the Bull
        and the Bear will argue over them.
      </p>
      <Convene />
    </Notice>
  );
}

const REPORT_LINKS = [
  ["verdict", "Verdict"],
  ["debate", "Debate"],
  ["evidence", "Evidence"],
  ["checks", "Checks"],
] as const;

function Report({ report, due }: { report: ReportView; due: boolean }) {
  const { verdict, evidence, sides, citedBy } = report;
  const { scores, stance, judge_stance, votes, borderline, kept_stance } =
    verdict;
  const all = weighsAll(verdict.decisive_factors);
  const lead = Math.abs(scores.bull - scores.bear);
  return (
    <>
      <StockHero
        pack={report}
        stance={stance}
        borderline={borderline}
        lean={kept_stance?.lean}
        action={due && <Convene again limited={report.limited} />}
      />
      <SectionNav links={REPORT_LINKS} />

      <Section
        id="verdict"
        label="Verdict"
        title={
          <>
            {stance}
            {borderline && ", borderline"}
            {kept_stance && ", kept"}.{" "}
            {kept_stance
              ? `The new run leaned ${kept_stance.lean}.`
              : lead
                ? `The ${scores.bull > scores.bear ? "Bull" : "Bear"} leads by ${lead} on the weight of the evidence.`
                : "The evidence weighs the same on both sides."}
          </>
        }
      >
        <div className="grid gap-4 lg:grid-cols-3">
          <Seen>
            <div
              data-ground="dark"
              className="card-blue flex min-h-full flex-col items-center justify-center gap-8 py-10"
            >
              <div className="dots" />
              <StanceSeal
                stance={stance}
                borderline={borderline}
                rim={`NSE ${report.symbol} · ${day(report.asOf)}`}
              />
              {votes && (
                <div className="w-full">
                  <Ballots votes={votes} />
                </div>
              )}
            </div>
          </Seen>
          <div className="flex flex-col justify-between gap-10 card lg:col-span-2">
            <p className="text-title tight">
              <CitedText text={verdict.summary} evidence={evidence} />
            </p>
            <dl className="grid gap-x-8 sm:grid-cols-3">
              {[
                ["Published stance", stance],
                ["The Judge's own call", judge_stance],
                ["Confidence", verdict.confidence],
              ].map(([term, value]) => (
                <div key={term} className="border-t border-rule py-4">
                  <dt className="text-small text-quiet">{term}</dt>
                  <dd className="mt-1 text-lead first-letter:uppercase">
                    {value}
                  </dd>
                </div>
              ))}
            </dl>
            {kept_stance ? (
              <KeptNote stance={stance} kept={kept_stance} />
            ) : judge_stance !== stance ? (
              <p className="text-small text-quiet">
                A stance is published only when the Judge&apos;s own call and
                the weights agree. Here they don&apos;t, so it is Neutral.
              </p>
            ) : null}
          </div>
        </div>
      </Section>

      <Section
        id="factors"
        label={all ? "The weights" : "Decisive factors"}
        title={
          all
            ? "Every argument, weighed by the Judge. Take one off and see."
            : "What tipped the scales, and what happens if you take it off."
        }
      >
        <Scales
          factors={verdict.decisive_factors}
          threshold={STANCE_LEAD}
          evidence={evidence}
        />
      </Section>

      <section
        id="debate"
        data-ground="dark"
        className="mt-20 bg-linear-to-b from-ink via-navy to-ink pt-16 pb-20 md:mt-28 md:pt-24"
      >
        <div className="mx-auto max-w-7xl px-4 md:px-8">
          <h2 className="sr-only">The debate</h2>
          <Debate
            sides={sides}
            factors={verdict.decisive_factors}
            evidence={evidence}
            bull={
              <Sculpture
                name="bull"
                sizes="(min-width: 768px) 420px, 46vw"
                className="h-auto w-full"
              />
            }
            bear={
              <Sculpture
                name="bear"
                sizes="(min-width: 768px) 272px, 30vw"
                className="h-auto w-full"
              />
            }
          />
        </div>
      </section>

      <Section
        label="What would change it"
        title="Developments that would move the verdict."
      >
        <ConditionList
          conditions={verdict.what_would_change_view}
          evidence={evidence}
        />
      </Section>

      <Limits pack={report} said={verdict.data_limitations} />

      <Section
        id="evidence"
        label="Evidence"
        title={`${Object.keys(evidence).length} items were put before the court. ${Object.keys(citedBy).length} were used.`}
      >
        <EvidenceBody pack={report} citedBy={citedBy} />
      </Section>

      <Section
        id="checks"
        label="Checks"
        title="Every answer was checked against the evidence before it counted."
      >
        <div className="grid gap-4 lg:grid-cols-3">
          <RunCard report={report} />
          <div className="lg:col-span-2">
            <ChecksPanel steps={report.checks} evidence={evidence} />
          </div>
        </div>
      </Section>
    </>
  );
}

function EvidenceBody({
  pack,
  citedBy,
}: {
  pack: PackView;
  citedBy?: ReportView["citedBy"];
}) {
  return (
    <>
      <FactTable
        groups={pack.factGroups}
        notes={pack.notes}
        citedBy={citedBy}
      />
      <h3 className="mt-14 mb-2 text-title tight">Headlines</h3>
      <p className="mb-6 text-small text-quiet">
        The agents see these headlines only, not the articles.
      </p>
      <NewsList news={pack.news} citedBy={citedBy} />
    </>
  );
}

/** What the data couldn't show: the gaps, and what the Judge said about them. */
function Limits({ pack, said = [] }: { pack: PackView; said?: string[] }) {
  const items = [
    ...(pack.limited ? [pack.limited] : []),
    ...pack.missing.map((m) => `Missing: ${m}`),
    // The Judge's own words, unless they only repeat the lists above.
    ...said.filter(
      (s) =>
        !/^none\b/i.test(s) &&
        s !== pack.limited &&
        !pack.missing.some((m) => s.includes(m)) &&
        !pack.notes.some((n) => n.label === s),
    ),
  ];
  return (
    <Section label="Limits" title="What the evidence couldn't show.">
      <ul className="max-w-3xl text-body md:ml-auto md:w-2/3 md:max-w-none">
        {items.map((m) => (
          <li key={m} className="border-t border-rule py-4">
            <CitedText text={m} evidence={pack.evidence} />
          </li>
        ))}
        {pack.notes.length > 0 && (
          <li className="border-t border-rule py-4">
            {pack.notes.length === 1
              ? "One note"
              : `${pack.notes.length} notes`}{" "}
            on the data{" "}
            <a href="#ev-NOTE1" className="underline underline-offset-4">
              in the evidence
            </a>
            .
          </li>
        )}
        {!items.length && !pack.notes.length && (
          <li className="border-t border-rule py-4 text-quiet">
            Nothing was missing from this stock&apos;s data.
          </li>
        )}
      </ul>
    </Section>
  );
}

function DataOnly({ pack }: { pack: PackView }) {
  return (
    <>
      <StockHero pack={pack} action={<Convene limited={pack.limited} />} />
      {(pack.limited || pack.missing.length + pack.notes.length > 0) && (
        <Limits pack={pack} />
      )}
      <Section
        id="evidence"
        label="Evidence"
        title="No report yet. This is what the court will see."
      >
        <EvidenceBody pack={pack} />
      </Section>
    </>
  );
}
