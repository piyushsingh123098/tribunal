"use client";

import {
  addTransitionType,
  startTransition,
  useEffect,
  useRef,
  useState,
  ViewTransition,
} from "react";
import { WAIT } from "@/lib/live/state";
import type { SculptureName } from "@/lib/view/art";
import css from "./arena.module.css";
import { ComeBack } from "./notify";
import { Pulse } from "./pulse";
import { Sculpture } from "./sculpture";

/** Nothing new for this long, and the arena takes the screen again. */
const GAP_MS = 15_000;
/** Long enough to see the Judge nod before the arena makes way. */
const NOD_MS = 900;
const BUSY = ["scroll", "pointermove", "pointerdown", "keydown"] as const;

/**
 * Whether the arena fills the screen: from the start until there is something
 * to read, and in every long gap after that. Someone who is scrolling or
 * moving the pointer is still reading, and can also say so.
 */
export function useArena({
  over,
  newsAt,
}: {
  over: boolean;
  newsAt: number | null;
}) {
  const [full, setFull] = useState(!over);
  const [reading, setReading] = useState(false);
  /** The banner's place is kept while it is away, so the page doesn't move. */
  const banner = useRef<HTMLDivElement>(null);
  const [kept, setKept] = useState(0);
  const show = (next: boolean) => {
    const height = banner.current?.offsetHeight;
    startTransition(() => {
      addTransitionType("scene");
      setFull(next);
      if (height) setKept(height);
    });
  };

  useEffect(() => {
    if (over) {
      const leave = setTimeout(() => show(false), NOD_MS);
      return () => clearTimeout(leave);
    }
    if (newsAt === null || reading) return;
    const shrink = setTimeout(() => show(false), NOD_MS);
    let gap: ReturnType<typeof setTimeout>;
    const wait = () => {
      clearTimeout(gap);
      gap = setTimeout(() => show(true), GAP_MS);
    };
    wait();
    for (const type of BUSY)
      window.addEventListener(type, wait, { passive: true });
    return () => {
      clearTimeout(shrink);
      clearTimeout(gap);
      for (const type of BUSY) window.removeEventListener(type, wait);
    };
  }, [over, newsAt, reading]);

  // The animations are CSS, so stopping them all takes one attribute.
  useEffect(() => {
    const root = document.documentElement;
    const look = () => root.toggleAttribute("data-away", document.hidden);
    look();
    document.addEventListener("visibilitychange", look);
    return () => {
      document.removeEventListener("visibilitychange", look);
      root.removeAttribute("data-away");
    };
  }, []);

  return {
    full,
    banner,
    kept,
    /** Keep the page until the reader asks for the arena. */
    read: () => {
      setReading(true);
      show(false);
    },
    watch: () => {
      setReading(false);
      show(true);
    },
  };
}

/** One of the three, under one name in the arena and the banner, so it moves between them. */
function Statue({
  who,
  sizes,
  checks = 0,
  className,
}: {
  who: SculptureName;
  sizes: string;
  checks?: number;
  className?: string;
}) {
  const nod = checks ? (checks % 2 ? css.nod : css.nodAgain) : "";
  return (
    <ViewTransition name={`statue-${who}`} share="statue" default="none">
      <div className={className}>
        <div className={css[who]}>
          <div className={who === "bull" ? "-scale-x-100" : nod}>
            <Sculpture
              name={who}
              sizes={sizes}
              eager
              className="h-auto w-full"
            />
          </div>
        </div>
      </div>
    </ViewTransition>
  );
}

/** Rings of halftone dots, large at the heart and small at the rim. */
const RINGS = [
  { r: 16, dots: 6, size: 6.4 },
  { r: 32, dots: 12, size: 5 },
  { r: 48, dots: 18, size: 3.6 },
  { r: 64, dots: 24, size: 2.4 },
  { r: 80, dots: 30, size: 1.4 },
].map(({ r, dots, size }, ring) => ({
  size,
  at: Array.from({ length: dots }, (_, i) => {
    const angle = ((i + (ring % 2) / 2) / dots) * 2 * Math.PI;
    return [r * Math.cos(angle), r * Math.sin(angle)].map((n) => n.toFixed(2));
  }),
}));

/** The clash: a burst in the colour of the side that struck. */
const Burst = ({ side }: { side: "bull" | "bear" }) => (
  <div
    className={`${css.burst} ${side === "bull" ? "text-bull" : `text-bear-fill ${css.second}`}`}
  >
    {RINGS.map(({ size, at }, i) => (
      <svg
        key={size}
        viewBox="-84 -84 168 168"
        fill="currentColor"
        style={{ "--i": i } as React.CSSProperties}
      >
        {at.map(([x, y]) => (
          <circle key={`${x} ${y}`} cx={x} cy={y} r={size} />
        ))}
      </svg>
    ))}
  </div>
);

/** The wait, filled: the two argue in turns while the Judge looks on. */
export function Arena({
  name,
  symbol,
  line,
  checks,
  entering,
  onRead,
  stages,
  elapsed,
}: {
  name: string;
  symbol: string;
  line: string;
  checks: number;
  /** The first time, the statues walk in. */
  entering: boolean;
  /** Back to what has been said, once there is something. */
  onRead?: () => void;
  stages: React.ReactNode;
  elapsed: string;
}) {
  return (
    <ViewTransition name="arena" share="arena" default="none">
      <section
        aria-label="The trial"
        data-entering={entering}
        className={`${css.arena} fixed inset-0 z-20 flex flex-col overflow-y-auto bg-ink pt-17 pb-8`}
      >
        <div aria-hidden className={css.dots} />
        <div className="relative z-10 mx-auto w-full max-w-7xl px-4 pt-3 md:h-0 md:px-8 md:pt-6">
          <p className="text-small text-quiet">Live trial, NSE: {symbol}</p>
          <h1 className="text-title tight md:max-w-xs md:text-head">{name}</h1>
        </div>
        <div aria-hidden className={css.stage}>
          <div className={css.ring}>
            <Statue
              who="judge"
              checks={checks}
              sizes="(min-width: 768px) 200px, 110px"
              className={css.above}
            />
            <Statue
              who="bull"
              sizes="(min-width: 768px) 540px, 58vw"
              className={css.left}
            />
            <Statue
              who="bear"
              sizes="(min-width: 768px) 300px, 32vw"
              className={css.right}
            />
            <Burst side="bull" />
            <Burst side="bear" />
          </div>
        </div>
        <div className="relative border-t border-rule bg-ink">
          <div className="mx-auto grid max-w-7xl gap-x-12 gap-y-4 px-4 py-4 md:grid-cols-2 md:px-8 md:py-6">
            <div className="flex items-start justify-between gap-6 md:col-start-1">
              <p role="status" className="text-body md:text-lead">
                {line}
              </p>
              <p className="flex shrink-0 items-center gap-3 text-body tabular-nums md:text-lead">
                <Pulse />
                <span>
                  <span className="sr-only">Time so far: </span>
                  {elapsed}
                </span>
              </p>
            </div>
            <div className="md:col-start-2 md:row-span-2 md:row-start-1">
              {stages}
              <p className="mt-3 text-center text-small text-quiet">{WAIT}</p>
            </div>
            <div className="flex flex-wrap items-start gap-2 md:col-start-1">
              {onRead && (
                <button
                  type="button"
                  onClick={onRead}
                  className="rounded-full border border-fg/50 px-4 py-2.5 text-small transition-colors hover:border-fg max-md:flex-1"
                >
                  Read the arguments
                </button>
              )}
              <ComeBack />
            </div>
          </div>
        </div>
      </section>
    </ViewTransition>
  );
}

/** The arena while there is something to read: a strip that stays at the top. */
export function Banner({
  ref,
  line,
  checks,
  still,
  stages,
  children,
}: {
  ref: React.Ref<HTMLDivElement>;
  line: string;
  checks: number;
  /** The argument is over. */
  still: boolean;
  stages: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <ViewTransition name="arena" share="arena" default="none">
      <div
        ref={ref}
        data-still={still}
        className={`${css.arena} sticky top-0 z-20 border-y border-rule bg-ink py-3`}
      >
        <div className="mx-auto grid max-w-7xl items-center gap-x-10 gap-y-3 px-4 md:grid-cols-2 md:px-8">
          <div className="flex min-h-16 items-center gap-4 md:gap-6">
            <div
              aria-hidden
              className="flex shrink-0 items-end gap-1.5 md:gap-3"
            >
              <Statue who="bull" sizes="80px" className="w-16 md:w-20" />
              <Statue
                who="judge"
                checks={checks}
                sizes="32px"
                className="mb-1 w-7 md:w-8"
              />
              <Statue who="bear" sizes="36px" className="w-8 md:w-9" />
            </div>
            <div>
              <p role="status" className="text-small md:text-body">
                {line}
              </p>
              {children}
            </div>
          </div>
          {stages}
        </div>
      </div>
    </ViewTransition>
  );
}
