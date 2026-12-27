"use client";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import type { Convened } from "@/lib/live/claim";
import { findRun, readRun, type Run } from "@/lib/live/feed";
import { Pulse } from "./pulse";

const loadTrial = () => import("./live-trial").then((m) => m.LiveTrial);
const LiveTrial = dynamic(loadTrial, {
  loading: () => (
    <div
      role="status"
      data-ground="dark"
      className="-mb-28 grid min-h-screen place-content-center bg-ink text-title text-fg"
    >
      <span className="sr-only">Opening the courtroom</span>
      <Pulse />
    </div>
  ),
});

/** `lost`: the request itself didn't get through. */
export type Answer = Convened | { state: "lost" };

type Court = {
  symbol: string;
  asking: boolean;
  answer: Answer | null;
  convene: () => void;
};
const CourtContext = createContext<Court | null>(null);

export function useCourt(): Court {
  const court = useContext(CourtContext);
  if (!court) throw new Error("useCourt outside a Courtroom");
  return court;
}

/**
 * Shows the stock's page, or its trial while one is on. Anyone who opens the
 * page during a trial joins it, so a reload loses nothing.
 */
export function Courtroom({
  ticker,
  symbol,
  name,
  madeAt,
  header,
  children,
}: {
  ticker: string;
  symbol: string;
  name: string;
  /** When the report on the page was made, if there is one. */
  madeAt?: string;
  header: React.ReactNode;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [run, setRun] = useState<Run | null>(null);
  const [asking, setAsking] = useState(false);
  const [answer, setAnswer] = useState<Answer | null>(null);

  useEffect(() => {
    let gone = false;
    // The page is complete without this, so a failure needs no message.
    findRun(ticker)
      .then((found) => !gone && found && setRun(found))
      .catch(() => {});
    return () => {
      gone = true;
    };
  }, [ticker]);

  const convene = useCallback(async () => {
    setAsking(true);
    setAnswer(null);
    // On its way while the court is asked.
    loadTrial().catch(() => {});
    let next: Answer;
    try {
      const res = await fetch(`/api/tribunal/${encodeURIComponent(symbol)}`, {
        method: "POST",
      });
      next = (await res.json()) as Answer;
      if (next.state === "started" || next.state === "joined") {
        const started = await readRun(next.run);
        scrollTo({ top: 0, behavior: "instant" });
        setRun(
          started ?? {
            id: next.run,
            ticker,
            created_at: new Date().toISOString(),
          },
        );
      }
      if (next.state === "cached") router.refresh();
    } catch {
      next = { state: "lost" };
    }
    setAnswer(next);
    setAsking(false);
  }, [router, symbol, ticker]);

  if (run)
    return (
      <LiveTrial
        run={run}
        name={name}
        symbol={symbol}
        header={header}
        madeAt={madeAt}
        onLeave={() => {
          setRun(null);
          setAnswer(null);
          scrollTo({ top: 0, behavior: "instant" });
        }}
      />
    );
  return (
    <CourtContext value={{ symbol, asking, answer, convene }}>
      {children}
    </CourtContext>
  );
}
