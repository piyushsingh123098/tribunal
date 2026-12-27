"use client";

import { useRef } from "react";
import { WAIT } from "@/lib/live/state";
import { ConveneBar } from "./convene-bar";
import { CourtLink } from "./court-link";
import { useCourt, type Answer } from "./courtroom";
import { Pulse } from "./pulse";
import { TrialsLeft, useTrialsLeft } from "./trials-left";

const link = "underline underline-offset-4";

function Reply({ answer, symbol }: { answer: Answer; symbol: string }) {
  const docket = (
    <CourtLink href="/#docket" title="The docket" className={link}>
      finished trials
    </CourtLink>
  );
  switch (answer.state) {
    case "busy":
      return (
        <>
          The court is hearing {answer.symbol}, and it holds one trial at a
          time.{" "}
          <CourtLink
            href={`/stock/${encodeURIComponent(answer.symbol)}`}
            title={answer.symbol}
            className={link}
          >
            Watch that one
          </CourtLink>
          , or ask again in a few minutes.
        </>
      );
    case "visitor_limit":
      return (
        <>
          You have started {answer.limit} trials today, which is the most for
          one visitor. The site runs on free AI allowances. Come back tomorrow,
          or read the {docket}.
        </>
      );
    case "day_limit":
      return (
        <>
          Today&apos;s {answer.limit} live trials have all been held. The site
          runs on free AI allowances, and they start again at midnight in India.
          Until then, read the {docket}.
        </>
      );
    case "no_such_stock":
      return (
        <>
          Yahoo Finance knows no NSE stock with the symbol {symbol}. Check the
          spelling, or read the {docket}.
        </>
      );
    case "too_fast":
      return <>That was a lot of requests. Ask again in a minute.</>;
    case "closed":
      return <>Live trials are closed right now. Read the {docket} instead.</>;
    case "lost":
      return <>The request didn&apos;t get through. Try again.</>;
    // The page changes by itself.
    case "cached":
    case "started":
    case "joined":
      return null;
  }
}

/** The button that starts a live trial, and the court's reply when it can't. */
export function Convene({
  again = false,
  limited,
}: {
  again?: boolean;
  /** Said first when there is little data on this stock. */
  limited?: string;
}) {
  const { symbol, asking, answer, convene } = useCourt();
  const button = useRef<HTMLButtonElement>(null);
  const lines = useTrialsLeft(answer);
  const label = again ? "Convene a new trial" : "Convene the tribunal";
  return (
    <div className="mt-8 max-w-lg">
      {limited && (
        <p
          role="note"
          className="mb-6 border-l-2 border-current pl-4 text-body"
        >
          {limited}
        </p>
      )}
      <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:gap-5">
        <button
          ref={button}
          type="button"
          onClick={convene}
          disabled={asking}
          className="shrink-0 rounded-full bg-white px-6 py-3.5 text-body font-medium text-ink transition-colors hover:bg-sky disabled:cursor-wait disabled:opacity-70"
        >
          {asking ? (
            <span className="flex items-center gap-3">
              Calling the court <Pulse />
            </span>
          ) : (
            label
          )}
        </button>
        <TrialsLeft lines={lines} />
      </div>
      <div role="status" className="mt-4 max-w-md text-small">
        {answer ? (
          <Reply answer={answer} symbol={symbol} />
        ) : (
          <span className="text-quiet">
            {again && "Newer data has come in since this report. "}
            You can watch the debate as it is written. {WAIT}
          </span>
        )}
      </div>
      <ConveneBar
        button={button}
        label={label}
        left={lines[0]}
        disabled={asking}
        onPress={() => {
          // The court answers beside the real button.
          button.current?.scrollIntoView({ block: "center" });
          convene();
        }}
      />
    </div>
  );
}
