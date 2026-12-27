import { layOut, TILES } from "@/lib/view/tiles";
import { Pulse } from "./pulse";
import { SiteHeader } from "./site-header";

/** Grey shapes where the content will be, so that nothing moves when it lands. */
const Bar = ({ className }: { className: string }) => (
  <div
    className={`bg-fg/15 ${className.includes("rounded") ? "" : "rounded-full"} ${className}`}
  />
);

const Waiting = ({ className }: { className: string }) => (
  <p role="status" className={className}>
    <span className="sr-only">Loading</span>
    <Pulse />
  </p>
);

export function StockSkeleton() {
  return (
    <div
      data-ground="dark"
      className="case-header relative overflow-hidden pb-10 sky"
    >
      <Waiting className="absolute top-52 right-1/2 translate-x-1/2 text-title lg:top-72 lg:right-1/4" />
      <SiteHeader />
      <div className="mx-auto max-w-7xl px-4 md:px-8">
        <div className="max-w-2xl pt-80 pb-14 md:pt-104 md:pb-20 lg:max-w-lg lg:pt-44 xl:max-w-xl">
          <Bar className="h-6 w-44" />
          <Bar className="mt-6 h-24 w-full rounded-lg md:h-36" />
          <Bar className="mt-6 h-5 w-full max-w-md" />
          <Bar className="mt-3 h-10 w-3/4 max-w-80 rounded-lg md:h-16" />
        </div>
        <div className="card-blue grid gap-10 lg:grid-cols-[20rem_1fr] lg:gap-16">
          <div>
            <Bar className="h-4 w-32" />
            <Bar className="mt-3 h-12 w-56" />
            <div className="mt-10 grid gap-8 lg:pt-10">
              <Bar className="h-4" />
              <Bar className="h-4" />
              <Bar className="h-4" />
            </div>
          </div>
          <div className="h-96 md:h-87" />
        </div>
      </div>
    </div>
  );
}

export function CaseSkeleton() {
  return (
    <div data-ground="dark" className="card-blue h-145">
      <Waiting className="absolute top-5 right-5 text-lead md:top-7 md:right-7" />
      <div className="dots" />
      <Bar className="h-4 w-24" />
      <Bar className="mt-3 h-8 w-48" />
      <div className="mt-24 grid gap-3">
        <Bar className="h-4" />
        <Bar className="h-4" />
        <Bar className="h-4 w-2/3" />
      </div>
    </div>
  );
}

export function DocketSkeleton({ count }: { count: number }) {
  return (
    <>
      <Waiting className="mb-4 text-lead" />
      <div aria-hidden className="mb-6 flex flex-wrap gap-2">
        {["w-16", "w-32", "w-24", "w-28", "w-40"].map((w) => (
          <Bar key={w} className={`h-9.5 ${w}`} />
        ))}
      </div>
      <div aria-hidden className={TILES}>
        {layOut(count).map((spot, i) => (
          <div key={i} className={spot.className}>
            <div
              className={`h-full rounded-lg bg-white p-4 md:p-6 ${spot.wide ? "min-h-80" : "min-h-62"}`}
            >
              <Bar className="h-4 w-16" />
              <Bar className="mt-3 h-6 w-3/4" />
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
