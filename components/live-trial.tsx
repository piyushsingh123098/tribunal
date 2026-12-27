"use client";

import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useReducer, useState } from "react";
import { follow, LOST_AFTER_MS, type Run } from "@/lib/live/feed";
import type { StepKey } from "@/lib/live/events";
import {
  applyRows,
  FAILED,
  STAGES,
  START,
  statusLine,
  WAIT,
  type LiveState,
  type StepNote,
} from "@/lib/live/state";
import { day } from "@/lib/view/format";
import type { Side } from "@/lib/view/report";
import { ArgumentCard } from "./argument-card";
import { Tally } from "./ballots";
import { CitedText } from "./cited";
import { Switch } from "./debate";
import { RebuttalLink } from "./rebuttal-link";
import { Balance } from "./scales";
import { Sculpture } from "./sculpture";
import { Seen } from "./seen";
import { StanceSeal } from "./stance-seal";

const SIDES = ["bull", "bear"] as const;
const NAME = { bull: "The Bull", bear: "The Bear" } as const;
/** How long the verdict stands before the full report takes its place. */
const REPORT_AFTER_S = 12;

/** "2:05" from milliseconds. */
const clock = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

function useNow(running: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [running]);
  return now;
}

/** Data, Opening, Rebuttal, Verdict, Checked: where the trial is, and when each part ended. */
function Stages({
  state,
  start,
  now,
}: {
  state: LiveState;
  start: number;
  now: number;
}) {
  const at = state.finished.length;
  return (
    <ol aria-label="Stages of the trial" className="grid grid-cols-5">
      {STAGES.map((name, i) => {
        const over = i < at;
        const active = i === at && !state.end;
        return (
          <li
            key={name}
            aria-current={active ? "step" : undefined}
            className="relative pt-5 text-center"
          >
            {i > 0 && (
              <span
                aria-hidden
                className={`absolute top-1.5 right-1/2 left-[-50%] border-t-2 transition-colors duration-700 ${i <= at ? "border-white" : "border-dotted border-fg/40"}`}
              />
            )}
            <span
              aria-hidden
              className={`absolute top-0 left-1/2 size-3.5 -translate-x-1/2 rounded-full border-2 transition-colors duration-500 ${over ? "border-white bg-white" : active ? "beat border-white bg-ink" : "border-[#5b6a8c] bg-ink"}`}
            />
            <span
              className={`block text-micro md:text-small ${over || active ? "font-medium" : "text-quiet"}`}
            >
              {name}
              {over && <span className="sr-only">, done</span>}
            </span>
            <span className="block figures text-micro text-quiet">
              {over
                ? clock(Date.parse(state.finished[i]!) - start)
                : active
                  ? clock(now - start)
                  : "\u00a0"}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** What the checks caught in an answer, where it happened. */
function Notes({ notes }: { notes: StepNote[] }) {
  if (!notes.length) return null;
  const list = (some: StepNote[]) => (
    <ul className="grid gap-2">
      {some.map((n) => (
        <li
          key={n.outcome + n.text}
          className="land rounded-md border border-dashed border-fg/50 px-3 py-2 text-small"
        >
          <span className="font-medium">
            {n.outcome === "sent_back" ? "Sent back: " : "Marked: "}
          </span>
          {n.text}
        </li>
      ))}
    </ul>
  );
  const more = notes.slice(1);
  return (
    <div className="mt-4">
      {list(notes.slice(0, 1))}
      {more.length > 0 && (
        <details className="mt-2">
          <summary className="cursor-pointer py-1 text-small text-quiet hover:text-fg">
            {more.length} more from the checks
          </summary>
          <div className="mt-1">{list(more)}</div>
        </details>
      )}
    </div>
  );
}

const Writing = ({ words }: { words: string }) => (
  <div className="py-6">
    <p className="text-small text-quiet">{words}</p>
    <div aria-hidden className="mt-4 grid gap-3">
      {["w-full", "w-11/12", "w-2/3"].map((w, i) => (
        <span
          key={w}
          className={`beat h-2.5 rounded-full bg-fg/20 ${w}`}
          style={{ animationDelay: `${i * 200}ms` }}
        />
      ))}
    </div>
  </div>
);

/** Items that arrive together are laid down one after another. */
const Land = ({ i, children }: { i: number; children: React.ReactNode }) => (
  <div className="land" style={{ "--i": i } as React.CSSProperties}>
    {children}
  </div>
);

function Bench({
  side,
  state,
  className,
}: {
  side: Side;
  state: LiveState;
  className: string;
}) {
  const evidence = state.pack?.evidence ?? {};
  const opening = state.openings[side];
  const rebuttal = state.rebuttals[side];
  const target = state.openings[side === "bull" ? "bear" : "bull"];
  const step = (round: "opening" | "rebuttal") =>
    state.steps[`${side}.${round}`];
  const busy = (round: "opening" | "rebuttal") => {
    const status = step(round)?.status;
    return status === "redoing" ? (
      <Writing words="Writing it again." />
    ) : status === "working" ? (
      <Writing
        words={round === "opening" ? "Writing its opening." : "Answering."}
      />
    ) : null;
  };
  return (
    <section
      aria-label={NAME[side]}
      data-ground="dark"
      className={`card-blue ${className}`}
    >
      <div
        aria-hidden
        className={`absolute inset-x-0 top-0 h-1.5 ${side === "bull" ? "bg-bull" : "bg-bear-fill"}`}
      />
      <h2
        className={`text-small font-medium ${side === "bull" ? "text-bull-text" : "text-bear-text"}`}
      >
        {NAME[side]}
      </h2>
      {!step("opening") && (
        <p className="py-6 text-small text-quiet">
          {state.pack ? "Reading the evidence." : "Waiting for the evidence."}
        </p>
      )}
      {opening && (
        <>
          <Land i={0}>
            <p className="mt-3 mb-6 max-w-prose text-title tight">
              <CitedText text={opening.thesis} evidence={evidence} />
            </p>
          </Land>
          {opening.arguments.map((a, i) => (
            <Land key={a.point} i={i + 1}>
              <ArgumentCard
                side={side}
                number={i + 1}
                argument={a}
                evidence={evidence}
              />
            </Land>
          ))}
        </>
      )}
      <Notes notes={step("opening")?.notes ?? []} />
      {!opening && busy("opening")}

      {step("rebuttal") && (
        <h3 className="mt-8 border-t-2 border-fg/40 pt-5 text-lead tight">
          Its answer to the {side === "bull" ? "Bear" : "Bull"}
        </h3>
      )}
      {rebuttal && (
        <div className="mt-3">
          {rebuttal.rebuttals.map((r, i) => (
            <Land key={r.counter} i={i}>
              <RebuttalLink
                side={side}
                rebuttal={r}
                target={target?.arguments[r.target_argument]?.point}
                evidence={evidence}
              />
            </Land>
          ))}
        </div>
      )}
      <Notes notes={step("rebuttal")?.notes ?? []} />
      {!rebuttal && busy("rebuttal")}
    </section>
  );
}

/** The Judge's votes as they are cast. */
function VoteRow({ state }: { state: LiveState }) {
  const more = !!state.steps["judge.vote2"];
  const votes = more ? [1, 2, 3] : [1];
  return (
    <div>
      <ol className={`grid gap-3 ${more ? "md:grid-cols-3" : "md:max-w-1/3"}`}>
        {votes.map((n) => {
          const vote = state.votes[n];
          const step = state.steps[`judge.vote${n}` as StepKey];
          return (
            <li
              key={n}
              className={`rounded-md border p-4 transition-colors duration-700 ${state.verdict?.votes?.ballots[n - 1]?.shown ? "border-judge" : "border-rule"} max-md:grid max-md:grid-cols-[5rem_1fr] max-md:gap-x-4`}
            >
              <p className="text-small text-quiet">Vote {n}</p>
              <div>
                {vote ? (
                  <Land i={0}>
                    <p className="font-display text-title md:mt-1">
                      {vote.stance}
                    </p>
                    <p className="mt-1 figures text-small">
                      <span className="text-bull-text">Bull {vote.bull}</span>
                      {" to "}
                      <span className="text-bear-text">Bear {vote.bear}</span>
                    </p>
                    {vote.judge_stance !== vote.stance && (
                      <p className="mt-2 text-micro text-quiet">
                        The Judge said {vote.judge_stance}, but the weights
                        don&apos;t back it.
                      </p>
                    )}
                  </Land>
                ) : (
                  <p className="beat text-small md:mt-2">
                    {step?.status === "redoing"
                      ? "Weighing it again"
                      : "Weighing"}
                  </p>
                )}
              </div>
              <div className="max-md:col-span-2">
                <Notes notes={step?.notes ?? []} />
              </div>
            </li>
          );
        })}
      </ol>
      {more && !state.verdict && (
        <p className="mt-4 text-small text-quiet">
          At least two votes must agree. A split vote is published as
          borderline.
        </p>
      )}
    </div>
  );
}

/** The verdict lands: the seal is stamped and the scales settle. */
function Ruling({ state, symbol }: { state: LiveState; symbol: string }) {
  const verdict = state.verdict!;
  const { scores, stance, judge_stance, borderline } = verdict;
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(true), 500);
    return () => clearTimeout(timer);
  }, []);
  return (
    <Seen className="mt-4">
      <div className="grid gap-4 lg:grid-cols-3">
        <div
          data-ground="dark"
          className="card-blue flex flex-col items-center justify-center gap-8 py-10"
        >
          <div className="dots" />
          <StanceSeal
            stance={stance}
            borderline={borderline}
            rim={`NSE ${symbol} · ${day(state.pack?.asOf ?? "")}`}
          />
          {verdict.votes && <Tally votes={verdict.votes} />}
        </div>
        <div
          data-ground="light"
          className="grid items-center gap-8 card text-fg sm:grid-cols-[14rem_1fr] lg:col-span-2"
        >
          <div className="mx-auto w-full max-w-56">
            <Balance
              bull={settled ? scores.bull : 0}
              bear={settled ? scores.bear : 0}
            />
            <p className="mt-3 flex justify-between text-small tabular-nums">
              <span className="text-bull-text">Bull {scores.bull}</span>
              <span className="text-bear-text">Bear {scores.bear}</span>
            </p>
          </div>
          <div>
            <p className="text-lead">
              <CitedText
                text={verdict.summary}
                evidence={state.pack?.evidence ?? {}}
              />
            </p>
            <dl className="mt-6 grid grid-cols-2 gap-4 border-t border-rule pt-4 text-small">
              <div>
                <dt className="text-quiet">The Judge&apos;s own call</dt>
                <dd>{judge_stance}</dd>
              </div>
              <div>
                <dt className="text-quiet">Confidence</dt>
                <dd className="first-letter:uppercase">{verdict.confidence}</dd>
              </div>
            </dl>
          </div>
        </div>
      </div>
    </Seen>
  );
}

/** Opens the finished report by itself, unless the reader wants to stay. */
function ToReport({ ready, onOpen }: { ready: boolean; onOpen: () => void }) {
  const [left, setLeft] = useState<number | null>(REPORT_AFTER_S);
  const open = useEffectEvent(onOpen);
  useEffect(() => {
    if (left === null) return;
    if (left <= 0) {
      // Never swap to a page that doesn't have the report yet.
      if (ready) open();
      return;
    }
    const timer = setTimeout(() => setLeft(left - 1), 1000);
    return () => clearTimeout(timer);
  }, [left, ready]);
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={ready ? onOpen : () => location.reload()}
        className="rounded-full bg-white px-4 py-2.5 text-small font-medium text-ink transition-colors hover:bg-sky"
      >
        Read the report
      </button>
      {left !== null && (
        <>
          <button
            type="button"
            onClick={() => setLeft(null)}
            className="rounded-full border border-fg/50 px-4 py-2.5 text-small transition-colors hover:border-fg"
          >
            Stay here
          </button>
          <p className="text-small text-quiet tabular-nums">
            {left > 0 ? `Opens in ${left} s` : "Opening"}
          </p>
        </>
      )}
    </div>
  );
}

/** A trial as it happens, from its first event to the saved report. */
export function LiveTrial({
  run,
  name,
  symbol,
  header,
  madeAt,
  onLeave,
}: {
  run: Run;
  name: string;
  symbol: string;
  header: React.ReactNode;
  /** When the report behind this view was made. */
  madeAt?: string;
  onLeave: () => void;
}) {
  const router = useRouter();
  const [state, addRows] = useReducer(applyRows, START);
  const [connected, setConnected] = useState(true);
  const [side, setSide] = useState<Side>("bull");
  const [madeBefore] = useState(madeAt);
  const start = Date.parse(run.created_at);
  const now = useNow(!state.end);
  const lost = !state.end && now - start > LOST_AFTER_MS;

  useEffect(() => follow(run.id, addRows, setConnected), [run.id]);

  // Ask the site for a page with the new report, then load it behind this one.
  const saved = state.end === "saved";
  useEffect(() => {
    if (!saved) return;
    fetch(`/api/tribunal/${encodeURIComponent(symbol)}/refresh`, {
      method: "POST",
    })
      .catch(() => {})
      .finally(() => router.refresh());
  }, [saved, router, symbol]);

  const rebutting = !!state.steps["bull.rebuttal"];
  const judging = !!state.steps["judge.vote1"];
  /** Lit while it is that side's turn. */
  const lit = (s: Side) =>
    (["opening", "rebuttal"] as const).some((r) => {
      const status = state.steps[`${s}.${r}`]?.status;
      return status === "working" || status === "redoing";
    });
  const failure =
    state.end && state.end !== "saved"
      ? FAILED[state.end]
      : lost
        ? "The court has gone quiet. This trial won't be finished."
        : null;
  const statue = "absolute bottom-0 transition duration-1000 ease-settle";
  return (
    <div
      data-ground="dark"
      className="-mb-28 min-h-screen bg-linear-to-b from-ink via-navy to-ink pb-24 text-fg"
    >
      {header}
      <div className="mx-auto max-w-7xl px-4 pt-10 md:px-8">
        <p className="text-small text-quiet">Live trial, NSE: {symbol}</p>
        <h1 className="mt-2 text-head tight md:text-display">{name}</h1>
        {!state.end && !lost && (
          <p className="mt-4 max-w-md text-body md:text-lead">{WAIT}</p>
        )}
        {failure && (
          <button
            type="button"
            onClick={onLeave}
            className="mt-6 rounded-full bg-white px-6 py-3 text-body font-medium text-ink transition-colors hover:bg-sky"
          >
            Back to the stock
          </button>
        )}
      </div>

      <div className="sticky top-0 z-20 mt-8 border-y border-rule bg-ink py-4">
        <div className="mx-auto grid max-w-7xl items-center gap-4 px-4 md:grid-cols-2 md:px-8">
          <div className="max-md:order-last max-md:min-h-12">
            <p role="status" className="text-small md:text-lead">
              {failure ?? statusLine(state)}
            </p>
            {!connected && !state.end && (
              <p className="mt-1 text-small text-quiet">
                The connection dropped. The trial goes on, and this page catches
                up when it is back.
              </p>
            )}
            {saved && (
              <ToReport
                ready={!!madeAt && madeAt !== madeBefore}
                onOpen={onLeave}
              />
            )}
            {judging && !saved && (
              <a
                href="#judge"
                className="mt-1 inline-block text-small underline underline-offset-4"
              >
                Go to the Judge
              </a>
            )}
          </div>
          <Stages state={state} start={start} now={now} />
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-4 md:px-8">
        <div aria-hidden className="relative h-48 overflow-hidden md:h-72">
          <div
            className={`${statue} left-0 w-[42%] max-w-68 md:left-[10%] ${rebutting ? "translate-x-[14%]" : ""} ${lit("bull") ? "" : "opacity-45"}`}
          >
            <div className="-scale-x-100">
              <Sculpture
                name="bull"
                sizes="(min-width: 768px) 272px, 42vw"
                className="h-auto w-full"
              />
            </div>
          </div>
          <p className="absolute inset-x-0 bottom-6 text-center font-display text-display md:bottom-14 md:text-colossal">
            v.
          </p>
          <div
            className={`${statue} right-[8%] w-[25%] max-w-37 md:right-[16%] ${rebutting ? "-translate-x-[24%]" : ""} ${lit("bear") ? "" : "opacity-45"}`}
          >
            <Sculpture
              name="bear"
              sizes="(min-width: 768px) 148px, 25vw"
              className="h-auto w-full"
            />
          </div>
        </div>
        <div className="flex justify-center border-t border-rule py-6 md:hidden">
          <Switch
            label="Side"
            options={[
              ["bull", "Bull"],
              ["bear", "Bear"],
            ]}
            value={side}
            onChange={setSide}
          />
        </div>
        <div className="grid items-start gap-4 border-rule md:grid-cols-2 md:border-t md:pt-6">
          {SIDES.map((s) => (
            <Bench
              key={s}
              side={s}
              state={state}
              className={s === side ? "" : "max-md:hidden"}
            />
          ))}
        </div>

        {judging && (
          <section
            id="judge"
            aria-label="The Judge"
            className="mt-20 scroll-mt-44 border-t border-rule pt-10 md:scroll-mt-28"
          >
            <div className="land grid items-end gap-8 pb-10 md:grid-cols-[1fr_2fr]">
              <Sculpture
                name="judge"
                sizes="(min-width: 768px) 224px, 128px"
                className="h-auto w-32 md:w-56"
              />
              <div>
                <h2 className="mb-5 text-title tight md:text-head">
                  The Judge {state.verdict ? "has ruled" : "is weighing"}
                </h2>
                <VoteRow state={state} />
              </div>
            </div>
            {state.verdict && <Ruling state={state} symbol={symbol} />}
          </section>
        )}
      </div>
    </div>
  );
}
