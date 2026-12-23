/** Bull against Bear as one bar, with the numbers. */
export function Weights({ bull, bear }: { bull: number; bear: number }) {
  return (
    <div>
      <div
        aria-hidden
        data-ground="dark"
        className="flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-ink p-0.5"
      >
        <span className="rounded-full bg-bull" style={{ flexGrow: bull }} />
        <span
          className="rounded-full bg-bear-fill"
          style={{ flexGrow: bear }}
        />
      </div>
      <p className="mt-2 flex justify-between text-micro tabular-nums">
        <span>Bull {bull}</span>
        <span>Bear {bear}</span>
      </p>
    </div>
  );
}
