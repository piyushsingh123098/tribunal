import type { Stance } from "@/lib/agents/schemas";
import { STATUES, type SculptureName } from "@/lib/view/art";
import { day, rupees } from "@/lib/view/format";
import type { PackView } from "@/lib/view/report";
import { DotField } from "./dot-field";
import { EvidenceChip } from "./evidence-chip";
import { Odometer } from "./odometer";
import { PriceChart } from "./price-chart";
import { LensSculpture } from "./sculpture";
import { Seen } from "./seen";
import { SiteHeader } from "./site-header";
import { StanceSeal } from "./stance-seal";

/**
 * Above the text up to tablets, beside it from there on. Each photo has its own
 * shape; these make them stand equally tall. The bull has no base, so beside
 * the text it stands on the price card.
 */
const STATUE_WIDTH: Record<SculptureName, string> = {
  bull: "top-16 right-0 w-72 md:w-104 lg:top-auto lg:bottom-0 lg:w-[42vw] xl:w-136",
  bear: "top-14 right-4 w-36 md:right-12 md:w-48 lg:top-16 lg:right-4 lg:w-92 xl:right-20",
  judge: "top-14 right-4 w-36 md:right-12 md:w-48 lg:w-80 xl:right-28",
};

/** Beside the statue where there is room, else on its corner, off the text. */
const SEAL_RIGHT: Record<SculptureName, string> = {
  bull: "xl:right-120",
  bear: "xl:right-96",
  judge: "xl:right-96",
};

/** The opening screen: who is on trial, over the price and three key figures. */
export function StockHero({
  pack,
  stance,
  borderline,
  lean,
  action,
}: {
  pack: PackView;
  /** Missing when no report exists yet. */
  stance?: Stance;
  borderline?: boolean;
  /** What the latest run gave, if the stance was kept from before. */
  lean?: Stance;
  /** Below the introduction, e.g. the button for a live trial. */
  action?: React.ReactNode;
}) {
  const { name, symbol, sector, industry, price, keyFacts } = pack;
  const statue = STATUES[stance ?? "Neutral"];
  const asOf = day(pack.asOf);
  return (
    <header
      data-ground="dark"
      className="case-header relative overflow-hidden pb-10 sky"
    >
      <DotField className="absolute inset-x-0 top-0 h-190 w-full" />
      <SiteHeader />
      <div className="relative mx-auto max-w-7xl px-4 md:px-8">
        <div className="relative">
          <LensSculpture
            name={statue}
            sizes="(min-width: 768px) 544px, 288px"
            className={`absolute ${STATUE_WIDTH[statue]}`}
          />
          {stance && (
            <div
              className={`case-seal absolute top-44 left-0 w-28 md:top-60 md:w-36 lg:top-auto lg:right-0 lg:bottom-6 lg:left-auto lg:w-28 xl:bottom-10 xl:w-44 ${SEAL_RIGHT[statue]}`}
            >
              <StanceSeal
                stance={stance}
                borderline={borderline}
                rim={`NSE ${symbol}`}
              />
            </div>
          )}
          {/* Narrow enough that a long name wraps before it reaches the statue. */}
          <div className="relative max-w-2xl pt-80 pb-14 md:pt-104 md:pb-20 lg:max-w-lg lg:pt-44 xl:max-w-xl">
            <p className="flex flex-wrap gap-2">
              <span className="pill bg-white font-medium text-ink">
                NSE: {symbol}
              </span>
              {[sector, industry].map(
                (x) =>
                  x && (
                    <span key={x} className="pill border border-fg/40">
                      {x}
                    </span>
                  ),
              )}
            </p>
            <h1 className="mt-6 text-head tight md:text-display">{name}</h1>
            <p className="mt-6 max-w-md text-body md:text-lead">
              {stance ? (
                <>
                  A Bull and a Bear argued over this stock using data from{" "}
                  {asOf}.{" "}
                  {lean ? (
                    <>
                      The Judge leaned {lean}, not clearly enough to change the
                      published stance: {stance}.
                    </>
                  ) : (
                    <>
                      The Judge&apos;s verdict: {stance}
                      {borderline && ", borderline"}.
                    </>
                  )}
                </>
              ) : (
                <>
                  The data from {asOf} is in. The Bull and the Bear haven&apos;t
                  argued over this stock yet.
                </>
              )}
            </p>
            {action}
          </div>
        </div>
        <Seen>
          <div className="card-blue grid gap-10 lg:grid-cols-[20rem_1fr] lg:gap-16">
            <div className="flex flex-col">
              <p className="text-small text-quiet">
                Price, {price ? day(price.date) : asOf}
              </p>
              {price ? (
                <>
                  <p className="mt-1 text-head tight md:text-display">
                    <Odometer value={rupees(price.now)} />
                  </p>
                  {price.change && (
                    <p className="mt-3">
                      <span className="pill bg-white/15 tabular-nums">
                        {price.change.value} on the day
                      </span>
                    </p>
                  )}
                </>
              ) : (
                <p className="mt-2 text-body">No price in the data.</p>
              )}
              <dl className="mt-10 lg:mt-auto lg:pt-10">
                {keyFacts.map((f) => (
                  <div
                    key={f.id}
                    className="flex items-center justify-between gap-3 border-t border-dotted border-rule py-3.5 text-small"
                  >
                    <dt className="flex items-center gap-2.5 text-quiet">
                      {f.label} <EvidenceChip id={f.id} item={f} />
                    </dt>
                    <dd className="text-body tabular-nums">{f.value}</dd>
                  </div>
                ))}
              </dl>
            </div>
            {price && <PriceChart price={price} />}
          </div>
        </Seen>
      </div>
    </header>
  );
}
