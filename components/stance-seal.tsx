import type { Stance } from "@/lib/agents/schemas";

/**
 * The verdict mark: a court stamp in judge gold. A borderline verdict has a
 * broken outer ring. `rim` runs around the edge, e.g. "NSE IEX 22 DEC 2026".
 */
export function StanceSeal({
  stance,
  borderline = false,
  rim,
  solid = false,
}: {
  stance: Stance;
  borderline?: boolean;
  rim: string;
  /** Ink on a gold disc, for light ground, where gold lines are too pale. */
  solid?: boolean;
}) {
  // Repeated until it is long enough to go round without stretching.
  const phrase = `TRIBUNAL · ${rim} · `.toUpperCase();
  const words = phrase
    .repeat(Math.max(1, Math.round(44 / phrase.length)))
    .replaceAll(" ", "\u00a0");
  // The rim text fills its circle whatever its length.
  const circle = 2 * Math.PI * 89;
  const pathId = `rim-${rim.replace(/\W/g, "")}-${stance}${borderline ? "-b" : ""}`;
  return (
    <figure className="w-full max-w-60">
      <svg
        viewBox="0 0 240 240"
        role="img"
        aria-label={`Verdict: ${stance}${borderline ? ", borderline" : ""}`}
        className={`stamp -rotate-6 ${solid ? "text-ink" : "text-judge"}`}
      >
        <defs>
          <path
            id={pathId}
            d="M120 120 m-89 0 a89 89 0 1 1 178 0 a89 89 0 1 1 -178 0"
          />
        </defs>
        {solid && <circle cx="120" cy="120" r="118" className="fill-judge" />}
        <g fill="none" stroke="currentColor">
          <circle
            cx="120"
            cy="120"
            r="116"
            strokeWidth="3"
            strokeDasharray={borderline ? "26 10.4" : undefined}
          />
          {/* Beading, like the edge of a coin. */}
          <circle
            cx="120"
            cy="120"
            r="108"
            strokeWidth="3"
            strokeLinecap="round"
            strokeDasharray="0 6.17"
          />
          <circle cx="120" cy="120" r="79" strokeWidth="1" />
        </g>
        <text
          fill="currentColor"
          fontSize="11"
          className="font-mono font-medium"
          aria-hidden
        >
          <textPath href={`#${pathId}`} textLength={circle - 4}>
            {words}
          </textPath>
        </text>
        <g fill="currentColor" textAnchor="middle" className="font-display">
          <text x="120" y={borderline ? 124 : 132} fontSize="37">
            {stance}
          </text>
          {borderline && (
            <text x="120" y="148" fontSize="20">
              borderline
            </text>
          )}
        </g>
      </svg>
    </figure>
  );
}
