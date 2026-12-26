import type { Metadata } from "next";
import { DotField } from "@/components/dot-field";
import { Pipeline } from "@/components/pipeline";
import { RuleLab } from "@/components/rule-lab";
import { LensSculpture } from "@/components/sculpture";
import { Section } from "@/components/section";
import { Seen } from "@/components/seen";
import { SectionNav } from "@/components/section-nav";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { REVOTE_LEADS, STANCE_LEAD } from "@/lib/agents/reasoning";
import evalRun from "@/lib/view/eval.json";
import { day } from "@/lib/view/format";

export const metadata: Metadata = {
  title: "Method, Tribunal",
  description:
    "How Tribunal turns public data into a debate and a verdict, and every check on the way. Educational research tool, not investment advice.",
  alternates: { canonical: "/method" },
};

const LINKS = [
  ["pipeline", "Pipeline"],
  ["checks", "Checks"],
  ["verdict", "Verdict"],
  ["limits", "Limits"],
] as const;

const SOURCES = [
  [
    "Prices and accounts",
    "Yahoo Finance",
    "Fetched every weekday after the market closes. Returns, averages and growth are worked out in code.",
  ],
  [
    "News",
    "Google News",
    "Headlines only, from the last 30 days. Analyst opinions and share-listing notices are filtered out.",
  ],
  [
    "Bank figures",
    "Company filings",
    "Bad loans, capital and margins, entered by hand each quarter from the banks' own filings.",
  ],
] as const;

/** What, how, and what happens to an answer that fails. */
const CHECKS: { group: string; items: [string, string, string][] }[] = [
  {
    group: "Is it true to the evidence?",
    items: [
      [
        "Citations",
        "Every point must cite a fact, headline or note that exists.",
        "Removed",
      ],
      [
        "Numbers",
        "Every number in the text must be in the data or in a cited headline.",
        "Redone",
      ],
      [
        "Descriptions",
        "A right number called the wrong thing, such as a quarter's growth called a year's.",
        "Redone",
      ],
      [
        "News",
        "A second, smaller model compares each claim with the headlines it cites.",
        "Redone or marked",
      ],
      [
        "Rebuttals",
        "The same model checks that the Judge describes each side's answer as it was given.",
        "Redone, then marked",
      ],
    ],
  },
  {
    group: "Is it a fair argument?",
    items: [
      [
        "Comparisons",
        "Words like “cheap” or “premium” need two figures to compare.",
        "Redone",
      ],
      [
        "Valuation",
        "Each side must weigh the price against returns or growth.",
        "Redone",
      ],
      [
        "Market context",
        "An opening point that rests on share prices alone is labelled, and its strength is capped at 2.",
        "Labelled",
      ],
      [
        "Momentum",
        "Share price moves alone can't decide a case. An argument that rests on nothing else gets no weight.",
        "No weight",
      ],
      [
        "Direction",
        "“Exceeds”, “below” or “more than” between two figures must be true of today's numbers.",
        "Redone, then marked",
      ],
      [
        "Conditions",
        "“What would change the view” must point both ways, be measurable, and not be true already.",
        "Redone, then dropped",
      ],
    ],
  },
  {
    group: "Is it fit to publish?",
    items: [
      [
        "Advice",
        "No trading calls, price targets or guarantees. Headlines that contain them are withheld.",
        "Redone",
      ],
      [
        "Gaps",
        "Missing data is listed on the page. If the Judge forgets a gap, code adds it.",
        "Filled in",
      ],
    ],
  },
];

const RUBRIC = [
  ["Accuracy", "Does every claim follow from its evidence?"],
  ["Depth", "Do the arguments say what the numbers mean together?"],
  ["Balance", "Is each side's strongest honest case there?"],
  ["Usefulness", "Is the view clear, with conditions you can check?"],
] as const;

const LIMITS = [
  [
    "Verdicts can change between runs.",
    "With the current rules, IEX came out Favourable in 3 of 3 runs, but two of those were 2 to 1 votes. Earlier versions gave 4 of 5 stocks a different stance a day apart. Voting steadies the Judge, but the two sides argue only once.",
  ],
  [
    "A verdict can lag behind the evidence.",
    "A stance changes only on a clear run or on two in a row. A stock whose case has become level may keep its old stance for a week, marked as kept.",
  ],
  [
    "More arguments can mean more weight.",
    "A side brings three to five arguments and their weights are added up, so five modest points can outweigh three strong ones.",
  ],
  [
    "There is nothing to compare a company with.",
    "The data has no peers, no history of valuations and no cash flow, so a stock is judged against its own figures only.",
  ],
  [
    "Some mistakes survive.",
    "An answer gets one second try. What still fails stays on the page, marked. A few kinds of mistake, such as answering a business point with price moves, aren't checked at all.",
  ],
  [
    "The news check is done by a small model.",
    "It can be wrong in both directions: it raises some false alarms, and it can miss a misreading.",
  ],
  [
    "It runs on free tiers.",
    "The daily allowance covers about four reports, so the stocks take turns. When the main model runs out, a second one can step in for a stock's first report.",
  ],
] as const;

export default function MethodPage() {
  return (
    <>
      <main>
        <header data-ground="dark" className="relative overflow-hidden sky">
          <DotField className="absolute inset-x-0 top-0 h-150 w-full" />
          <SiteHeader />
          <div className="relative mx-auto max-w-7xl px-4 pt-20 pb-68 md:px-8 md:pt-32 md:pb-72">
            <LensSculpture
              name="judge"
              sizes="(min-width: 768px) 288px, 112px"
              className="absolute top-60 right-4 w-28 md:top-10 md:right-24 md:w-72"
            />
            <h1 className="relative max-w-3xl text-display tight md:text-colossal">
              How a trial works
            </h1>
            <p className="relative mt-8 max-w-60 text-lead md:max-w-lg">
              Language models are good at arguing and bad at being right. So
              here they only argue, and code keeps them honest.
            </p>
          </div>
        </header>
        <div className="-mt-44 md:-mt-40">
          <SectionNav links={LINKS} />
        </div>

        <Section
          id="pipeline"
          label="Pipeline"
          title="From public data to a verdict, in four steps."
        >
          <Seen>
            <Pipeline />
          </Seen>
          <dl className="mt-4 grid gap-4 md:grid-cols-3">
            {SOURCES.map(([what, where, how]) => (
              <div key={what} className="card">
                <dt className="text-small text-quiet">{what}</dt>
                <dd>
                  <p className="mt-1 text-lead tight">{where}</p>
                  <p className="mt-3 text-small">{how}</p>
                </dd>
              </div>
            ))}
          </dl>
          <p className="mt-10 max-w-prose text-body md:ml-[calc((100%+1.25rem)/3)]">
            Everything the models may use is in a numbered data pack. They are
            given nothing else: no web search and no live prices. A value that
            can&apos;t be right, such as a P/E of 9,000, is thrown out and shown
            as missing.
          </p>
        </Section>

        <Section
          id="checks"
          label="Checks"
          title="Thirteen ways to fail. One second chance."
        >
          <div className="grid gap-12">
            {CHECKS.map(({ group, items }) => (
              <div key={group} className="grid gap-4 md:grid-cols-3">
                <h3 className="text-lead tight">{group}</h3>
                <dl className="md:col-span-2">
                  {items.map(([name, what, then]) => (
                    <div
                      key={name}
                      className="grid gap-x-6 gap-y-1 border-t border-rule py-4 sm:grid-cols-[8rem_1fr_8rem]"
                    >
                      <dt className="text-body font-medium">{name}</dt>
                      <dd className="text-body">{what}</dd>
                      <dd className="text-small text-quiet sm:text-right">
                        {then}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            ))}
          </div>
        </Section>

        <Section
          id="verdict"
          label="Verdict"
          title="The Judge weighs. Code decides. Try the rule."
        >
          <RuleLab threshold={STANCE_LEAD} revote={REVOTE_LEADS} />
          <div className="mt-10 grid gap-x-12 gap-y-6 text-body md:grid-cols-2">
            <p>
              The Judge gives every argument a weight of 0 to 3, after saying
              what the other side&apos;s answer did to it. Code adds them up. A
              lead of {STANCE_LEAD} or more makes a verdict Favourable or
              Cautious. With three votes, the majority is published. If they
              don&apos;t all agree, the verdict is marked borderline; if no two
              agree, it is Neutral.
            </p>
            <p>
              Confidence is low when a key figure is missing or the lead is 1 or
              less. It is high only when the lead is {STANCE_LEAD} or more, the
              Judge agrees, no data is missing or in doubt, and the votes
              weren&apos;t split. Otherwise it is medium.
            </p>
            <p className="md:col-span-2 md:max-w-prose">
              Each stock is heard again about once a week. A new run changes the
              published stance when all its votes agree and its confidence is
              medium or high, or when it is the second in a row to lean the same
              way. Until then the old stance stays, marked as kept, with the new
              lean beside it.
            </p>
          </div>
        </Section>

        <Section
          label="Testing"
          title="Five stocks are the exam that every set of prompts sits."
        >
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="card">
              <p className="text-body">
                The latest test, on {day(evalRun.date)}, had {evalRun.answers}{" "}
                answers. {evalRun.redone} were sent back.{" "}
                {evalRun.unverifiedNumbers} unverified{" "}
                {evalRun.unverifiedNumbers === 1 ? "number" : "numbers"} and{" "}
                {evalRun.bannedTerms} forbidden words were left at the end. A
                report took about{" "}
                {(
                  Math.round(evalRun.tokensPerReport / 1000) * 1000
                ).toLocaleString("en-IN")}{" "}
                tokens.
              </p>
              <a
                href={`https://github.com/piyushsingh123098/tribunal/blob/engine-v1.1/evals/results/${evalRun.file}`}
                className="mt-4 inline-block py-1 text-small underline decoration-fg/40 underline-offset-4 hover:decoration-fg"
              >
                Read the full results on GitHub
              </a>
            </div>
            <div className="card">
              <p className="text-body">
                Code can&apos;t judge everything. A person can score each report
                from 1 to 5 on four questions:
              </p>
              <dl className="mt-4">
                {RUBRIC.map(([name, question]) => (
                  <div
                    key={name}
                    className="grid grid-cols-[7rem_1fr] border-t border-rule py-3 text-small"
                  >
                    <dt className="font-medium">{name}</dt>
                    <dd>{question}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
        </Section>

        <Section
          id="limits"
          label="Known limits"
          title="What this court gets wrong."
        >
          <ol className="md:ml-[calc((100%+1.25rem)/3)]">
            {LIMITS.map(([what, why]) => (
              <li key={what} className="border-t border-rule py-6">
                <h3 className="text-lead tight">{what}</h3>
                <p className="mt-2 max-w-prose text-body">{why}</p>
              </li>
            ))}
          </ol>
        </Section>
      </main>
      <SiteFooter />
    </>
  );
}
