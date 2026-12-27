import type { Metadata } from "next";
import { Suspense } from "react";
import { CourtLink } from "@/components/court-link";
import { Docket } from "@/components/docket";
import { DotField } from "@/components/dot-field";
import { Odometer } from "@/components/odometer";
import { SearchField } from "@/components/search";
import { Section } from "@/components/section";
import { Seen } from "@/components/seen";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { CaseSkeleton, DocketSkeleton } from "@/components/skeleton";
import { Stages } from "@/components/stages";
import { TodaysCase } from "@/components/todays-case";
import { SHOWCASE_SYMBOLS } from "@/lib/data/showcase";
import { loadDocket } from "@/lib/view/docket";
import evalRun from "@/lib/view/eval.json";
import { day } from "@/lib/view/format";
import { loadStock } from "@/lib/view/load";

export const metadata: Metadata = {
  title: "Tribunal: every stock gets a trial",
  description:
    "A Bull and a Bear argue over an Indian stock, and a Judge decides. Every claim is tied to its evidence. Educational research tool, not investment advice.",
  alternates: { canonical: "/" },
};

export default function Home() {
  return (
    <>
      <main>
        <header data-ground="dark" className="relative overflow-clip sky">
          <DotField className="absolute inset-x-0 top-0 h-200 w-full" />
          <SiteHeader />
          <div className="relative mx-auto grid max-w-7xl gap-x-12 px-4 pb-24 md:px-8 lg:grid-cols-12 lg:pb-32">
            <div className="pt-16 md:pt-28 lg:sticky lg:top-0 lg:col-span-7 lg:self-start">
              <h1 className="text-display tight md:text-colossal">
                Every stock gets{" "}
                <span className="font-display font-normal tracking-tight">
                  a trial.
                </span>
              </h1>
              <p className="mt-8 max-w-md text-lead">
                A Bull argues for it, a Bear argues against it, and a Judge
                decides. You can check every word against the evidence.
              </p>
              <div className="mt-8">
                <SearchField />
              </div>
            </div>
            <div className="pt-64 md:pt-100 lg:col-span-5">
              <Suspense fallback={<CaseSkeleton />}>
                <Featured />
              </Suspense>
            </div>
          </div>
        </header>

        <Section
          label="The trial"
          title="Two sides argue. One judge decides. Code checks all three."
        >
          <Stages />
        </Section>

        <Section
          id="docket"
          label="The docket"
          title="Fifteen companies take turns in court, week after week."
        >
          <Suspense
            fallback={<DocketSkeleton count={SHOWCASE_SYMBOLS.length} />}
          >
            <DocketTiles />
          </Suspense>
        </Section>

        <Trust />
      </main>
      <SiteFooter />
    </>
  );
}

async function Featured() {
  const symbol = (await loadDocket())?.featured;
  const page = symbol ? await loadStock(symbol) : null;
  return page?.kind === "report" ? <TodaysCase report={page.report} /> : null;
}

async function DocketTiles() {
  const docket = await loadDocket();
  return docket ? (
    <Docket entries={docket.entries} />
  ) : (
    <p className="card text-body">
      The database didn&apos;t answer. Reload the page in a minute.
    </p>
  );
}

const COUNTS = [
  [
    evalRun.newsClaims,
    "claims about the news, each compared with the headline it cites",
  ],
  [evalRun.misreadings, "misread headlines caught and sent back"],
  [
    evalRun.redone,
    `of ${evalRun.answers} answers sent back to be done again, for any reason`,
  ],
] as const;

/** Text only, on purpose: the one quiet part of the page. */
function Trust() {
  return (
    <Section
      label="Why trust it"
      title="You don't have to. Every number and every citation is checked before you see it."
    >
      <Seen>
        <div className="grid gap-12 md:grid-cols-3">
          <div>
            <p className="text-colossal tight">
              <Odometer value={String(evalRun.unverifiedNumbers)} />
            </p>
            <p className="mt-2 max-w-60 text-body">
              made-up {evalRun.unverifiedNumbers === 1 ? "number" : "numbers"}{" "}
              left in the {evalRun.stocks} reports of our latest test
              {evalRun.unverifiedNumbers > 0 && ", marked where it stands"}
            </p>
          </div>
          <div className="md:col-span-2">
            <dl>
              {COUNTS.map(([n, what]) => (
                <div
                  key={what}
                  className="grid grid-cols-[5rem_1fr] items-baseline gap-4 border-t border-rule py-5 md:grid-cols-[8rem_1fr]"
                >
                  <dt className="order-2 text-body md:text-lead">{what}</dt>
                  <dd className="text-head tight">
                    <Odometer value={String(n)} />
                  </dd>
                </div>
              ))}
            </dl>
            <p className="max-w-prose border-t border-rule pt-5 text-small text-quiet">
              From the test of {day(evalRun.date)}, prompts {evalRun.version}.
              Some problems survive a second try: {evalRun.partly} claims were
              only partly backed by their headline. Those stay on the page,
              marked.
            </p>
            <CourtLink
              href="/method"
              title="How a trial works"
              className="mt-8 inline-block rounded-full bg-ink px-6 py-3 text-small font-medium text-white transition-colors hover:bg-royal"
            >
              See every check
            </CourtLink>
          </div>
        </div>
      </Seen>
    </Section>
  );
}
