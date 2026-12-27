import { STAGES, type LiveState } from "@/lib/live/state";

/** "2:05" from milliseconds. */
export const clock = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

/** Data, Opening, Rebuttal, Verdict, Checked: where the trial is, and when each part ended. */
export function Stages({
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
