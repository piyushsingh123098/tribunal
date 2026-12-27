import type { Metadata } from "next";
import { Suspense } from "react";
import { Badge, Unverified } from "@/components/badge";
import { Ballots } from "@/components/ballots";
import { Debate } from "@/components/debate";
import { DotField } from "@/components/dot-field";
import { Odometer } from "@/components/odometer";
import { PriceChart } from "@/components/price-chart";
import { RunCard } from "@/components/run-card";
import { Scales } from "@/components/scales";
import { Pulse } from "@/components/pulse";
import { Sculpture } from "@/components/sculpture";
import { Section } from "@/components/section";
import { Seen } from "@/components/seen";
import { StanceSeal } from "@/components/stance-seal";
import { STANCE_LEAD } from "@/lib/agents/reasoning";
import type { Stance } from "@/lib/agents/schemas";
import { loadStock } from "@/lib/view/load";
import type { Votes } from "@/lib/view/report";

export const metadata: Metadata = {
  title: "Design, Tribunal",
  description:
    "The colours, type, sculptures and components that Tribunal's pages are made of.",
  robots: { index: false, follow: false },
};

const COLOURS = [
  ["Ink", "#070B17", "Text, the deepest ground", "bg-ink text-white"],
  ["Navy", "#0B1F4D", "Blue cards, the debate", "bg-navy text-white"],
  ["Royal", "#1546B0", "The middle of the sky", "bg-royal text-white"],
  ["Sky", "#8DBBF8", "Daylight, chart fill", "bg-sky"],
  ["Paper", "#F4F6FB", "Page ground", "bg-paper"],
  ["White", "#FFFFFF", "Cards", "bg-white"],
  ["Lime", "#D4F33A", "The Bull only", "bg-bull"],
  ["Oxblood", "#8E2B2B", "The Bear only", "bg-bear text-white"],
  ["Gold", "#C9A45C", "The Judge only", "bg-judge"],
] as const;

const SIZES = [
  ["72", "tight text-head md:text-display", "Company names and prices"],
  ["44", "tight text-head", "Section headings"],
  ["28", "tight text-title", "Summaries and theses"],
  ["20", "text-lead", "Factors"],
  ["16", "text-body", "Arguments and headlines"],
  ["14", "text-small", "Reasons, table rows and labels"],
  ["12", "text-micro", "Sources, dates and chips"],
] as const;

const ballot = (stance: Stance, bull: number, bear: number, shown = false) => ({
  stance,
  bull,
  bear,
  shown,
});
const SEALS: { stance: Stance; votes: Votes }[] = [
  {
    stance: "Favourable",
    votes: {
      tally: "1–0",
      words: "1 Favourable",
      ballots: [ballot("Favourable", 6, 1, true)],
    },
  },
  {
    stance: "Cautious",
    votes: {
      tally: "2–1",
      words: "2 Cautious, 1 Neutral",
      borderline: "split",
      ballots: [
        ballot("Cautious", 2, 5, true),
        ballot("Neutral", 3, 4),
        ballot("Cautious", 1, 5),
      ],
    },
  },
  {
    stance: "Neutral",
    votes: {
      tally: "1–1–1",
      words: "1 Favourable, 1 Neutral, 1 Cautious",
      borderline: "no_majority",
      ballots: [
        ballot("Favourable", 5, 2),
        ballot("Neutral", 3, 3, true),
        ballot("Cautious", 2, 5),
      ],
    },
  },
];

export default function DesignPage() {
  return (
    <main className="pb-24">
      <header
        data-ground="dark"
        className="relative overflow-hidden px-4 pt-40 pb-64 sky md:px-16"
      >
        <DotField className="absolute inset-0 size-full" />
        <h1 className="relative text-head tight md:text-display">
          Rules of the court
        </h1>
        <p className="relative mt-4 max-w-md text-lead">
          Every colour, size and component in Tribunal, shown with the latest
          stored report on IEX.
        </p>
      </header>

      <Section label="Colour" title="Night sky to paper, and three parties.">
        <div className="grid grid-cols-2 gap-2 md:grid-cols-3">
          {COLOURS.map(([name, hex, use, cls]) => (
            <div
              key={name}
              className={`flex h-36 flex-col justify-end rounded-lg border border-rule p-5 ${cls}`}
            >
              <p className="text-body font-medium">{name}</p>
              <p className="figures text-micro">{hex}</p>
              <p className="mt-1 text-micro">{use}</p>
            </div>
          ))}
        </div>
      </Section>

      <Section label="Type" title="One voice for reading, one for the verdict.">
        {SIZES.map(([px, cls, words]) => (
          <div
            key={px}
            className="grid items-baseline gap-2 border-t border-rule py-4 md:grid-cols-[4rem_1fr]"
          >
            <p className="figures text-micro text-quiet">{px}</p>
            <p className={cls}>{words}</p>
          </div>
        ))}
        <div className="grid gap-4 pt-8 md:grid-cols-3">
          <div className="card">
            <p className="text-head tight">Hanken Grotesk</p>
            <p className="mt-3 text-small text-quiet">Reading and numbers.</p>
          </div>
          <div className="card">
            <p className="font-display text-head">Instrument Serif</p>
            <p className="mt-3 text-small text-quiet">
              The court speaks: stances, the seal, &ldquo;v.&rdquo;
            </p>
          </div>
          <div className="card">
            <p className="figures text-title">F12 N9 NOTE1</p>
            <p className="mt-3 text-small text-quiet">
              JetBrains Mono, for evidence IDs and run details.
            </p>
          </div>
        </div>
      </Section>

      <Section label="Art" title="Same cut, same grey, same light.">
        <div
          data-ground="dark"
          className="card-blue grid grid-cols-3 items-end gap-4 md:gap-16"
        >
          <div className="dots" />
          {(["bull", "judge", "bear"] as const).map((name) => (
            <Sculpture
              key={name}
              name={name}
              alt={`Sculpture: ${name}`}
              sizes="33vw"
              className="h-auto w-full"
            />
          ))}
        </div>
      </Section>

      <Section
        label="Seals"
        title="Every state of a verdict. These are examples, not real ones."
      >
        <div className="grid gap-4 md:grid-cols-3">
          {SEALS.map(({ stance, votes }) => (
            <Seen key={stance}>
              <div
                data-ground="dark"
                className="card-blue flex min-h-full flex-col items-center gap-8"
              >
                <div className="dots" />
                <StanceSeal
                  stance={stance}
                  borderline={!!votes.borderline}
                  rim="Example"
                />
                <div className="w-full">
                  <Ballots votes={votes} />
                </div>
              </div>
            </Seen>
          ))}
        </div>
        <p className="mt-6 flex flex-wrap items-center gap-3 text-small text-quiet">
          Flags: <Unverified /> a check failed twice.{" "}
          <Badge>Market context</Badge> price facts only, so it can&apos;t
          decide the verdict.
        </p>
      </Section>

      <Section label="Waiting" title="One sign for every wait.">
        <p className="flex items-center gap-6 text-head">
          <Pulse /> <span className="text-lead">Calling the court</span>
        </p>
      </Section>

      <Suspense>
        <Live />
      </Suspense>
    </main>
  );
}

async function Live() {
  const page = await loadStock("IEX");
  if (page.kind !== "report")
    return (
      <Section label="Live parts" title="The IEX report couldn't be loaded.">
        <p className="text-body text-quiet">
          Check the Supabase settings in .env.local, then reload.
        </p>
      </Section>
    );
  const { report } = page;
  return (
    <>
      <Section label="Chart" title="Hover, drag or use the arrow keys.">
        <div className="grid gap-4 lg:grid-cols-3">
          <Seen className="lg:col-span-2">
            <div data-ground="dark" className="card-blue">
              {report.price && (
                <>
                  <p className="mb-6 text-head tight">
                    <Odometer value={`₹${report.price.now}`} />
                  </p>
                  <PriceChart price={report.price} />
                </>
              )}
            </div>
          </Seen>
          <RunCard report={report} />
        </div>
      </Section>
      <Section label="Scales" title="Switch a factor off and watch them tip.">
        <Scales
          factors={report.verdict.decisive_factors}
          threshold={STANCE_LEAD}
          evidence={report.evidence}
        />
      </Section>
      <section data-ground="dark" className="mt-20 bg-ink pt-16 pb-20">
        <div className="mx-auto max-w-7xl px-4 md:px-8">
          <h2 className="text-title tight md:text-head">Bull against Bear</h2>
          <Debate
            sides={report.sides}
            factors={report.verdict.decisive_factors}
            evidence={report.evidence}
            bull={
              <Sculpture name="bull" sizes="420px" className="h-auto w-full" />
            }
            bear={
              <Sculpture name="bear" sizes="272px" className="h-auto w-full" />
            }
          />
        </div>
      </section>
    </>
  );
}
