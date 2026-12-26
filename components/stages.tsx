import type { SculptureName } from "@/lib/view/art";
import { LensSculpture } from "./sculpture";
import { Seen } from "./seen";

const STAGES: {
  who: string;
  statue: SculptureName;
  when: string;
  what: string;
  mark: string;
  from: string;
  /** The bull is turned round to face the bear. */
  size: string;
}[] = [
  {
    who: "Bull",
    statue: "bull",
    when: "T+0",
    what: "Makes the best honest case for the stock. Every point must cite a numbered fact or headline.",
    mark: "bg-bull",
    from: "-80px",
    size: "w-34 md:w-[88%] -scale-x-100",
  },
  {
    who: "Bear",
    statue: "bear",
    when: "T+0, then T+1",
    what: "Argues against, from the same evidence and at the same moment. Then each side answers the other.",
    mark: "bg-bear-fill",
    from: "80px",
    size: "w-22 md:w-[58%]",
  },
  {
    who: "Judge",
    statue: "judge",
    when: "T+2",
    what: "Weighs every argument of both sides, up to three times. Code adds up the weights and sets the verdict.",
    mark: "bg-judge",
    from: "0px",
    size: "w-20 md:w-[52%]",
  },
];

/** The three voices on one timeline. */
export function Stages() {
  return (
    <Seen>
      <div
        data-ground="dark"
        className="card-blue px-5 pt-10 pb-8 md:px-10 md:pt-14 md:pb-12"
      >
        <div className="dots" />
        <ol className="grid gap-10 md:grid-cols-3 md:gap-8">
          {STAGES.map((s, i) => (
            <li
              key={s.who}
              className="grid grid-cols-[1fr_9rem] gap-4 md:flex md:flex-col"
            >
              <div className="order-2 flex items-end justify-center md:order-none md:h-110">
                <div
                  className="arrive flex w-full justify-center"
                  style={{ "--i": i, "--from": s.from } as React.CSSProperties}
                >
                  <LensSculpture
                    name={s.statue}
                    sizes="(min-width: 768px) 360px, 144px"
                    lazy
                    className={`relative ${s.size}`}
                  />
                </div>
              </div>
              <div className="relative border-l border-dotted border-fg/50 pl-6 md:border-t md:border-l-0 md:pt-8 md:pl-0">
                <span
                  aria-hidden
                  className={`absolute top-1 -left-1.5 size-3 rounded-full ring-6 ring-fg/15 md:-top-1.5 md:left-0 ${s.mark}`}
                />
                <p className="figures text-micro text-quiet">{s.when}</p>
                <h3 className="mt-1 text-title tight md:text-head">{s.who}</h3>
                <p className="mt-3 max-w-xs text-small md:text-body">
                  {s.what}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </Seen>
  );
}
