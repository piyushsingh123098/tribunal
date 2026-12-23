import type { Votes } from "@/lib/view/report";

const WHY = {
  split: "The votes were split, so this verdict is borderline.",
  no_majority: "No two votes agreed, so the verdict is Neutral.",
} as const;

/** How the vote went, in a sentence. */
function Count({ votes: { ballots, tally, words } }: { votes: Votes }) {
  if (ballots.length > 1)
    return (
      <>
        <span className="font-medium tabular-nums">{tally}</span> vote: {words}
      </>
    );
  return Math.abs(ballots[0]!.bull - ballots[0]!.bear) > 1
    ? "One vote: its lead was too clear to need more"
    : "One vote: the two sides were level, or nearly";
}

/** The count and why it is borderline, where the votes themselves are shown nearby. */
export function Tally({ votes }: { votes: Votes }) {
  return (
    <div className="text-center">
      <p className="text-small">
        <Count votes={votes} />
      </p>
      {votes.borderline && (
        <p className="mt-2 text-small text-quiet">{WHY[votes.borderline]}</p>
      )}
    </div>
  );
}

/** How each of the Judge's votes went, with its weights. */
export function Ballots({ votes }: { votes: Votes }) {
  const { ballots, borderline } = votes;
  return (
    <div>
      <p className="text-small">
        <Count votes={votes} />
      </p>
      <ol className="mt-3 grid grid-cols-3 gap-2">
        {ballots.map((b, i) => (
          <li
            key={i}
            className={`rounded-md border p-3 ${b.shown ? "border-judge" : "border-rule"}`}
          >
            <p className="text-micro text-quiet">Vote {i + 1}</p>
            <p className="mt-1 font-display text-lead">{b.stance}</p>
            <p className="figures text-micro">
              <span className="text-bull-text">{b.bull}</span>
              {" to "}
              <span className="text-bear-text">{b.bear}</span>
            </p>
          </li>
        ))}
      </ol>
      <p className="mt-3 text-micro text-quiet">
        {borderline && `${WHY[borderline]} `}
        {ballots.length > 1 && "The reasoning shown is from the outlined vote."}
      </p>
    </div>
  );
}
