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

/** Each photo has its own shape; these make them stand equally tall. The bull has no base, so it stands on the price card. */
const STATUE_WIDTH: Record<SculptureName, string> = {
  bull: "w-72 md:w-88 lg:w-136 right-0 top-16 md:top-auto md:bottom-0",
  bear: "w-36 md:w-92 right-4 md:right-20 top-14 md:top-16",
  judge: "w-36 md:w-80 right-4 md:right-28 top-14 md:top-14",
};

/** At the statue's feet, as on the share images. */
const SEAL_RIGHT: Record<SculptureName, string> = {
  bull: "md:right-72 md:left-auto lg:right-120",
  bear: "md:right-80 md:left-auto lg:right-96",
  judge: "md:right-80 md:left-auto lg:right-96",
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
              className={`case-seal absolute top-44 left-0 w-28 md:top-auto md:bottom-10 lg:w-44 ${SEAL_RIGHT[statue]}`}
            >
              <StanceSeal
                stance={stance}
                borderline={borderline}
                rim={`NSE ${symbol}`}
              />
            </div>
          )}
          <div className="relative max-w-2xl pt-80 pb-14 md:pt-44 md:pb-20">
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
