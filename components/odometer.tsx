/** A number whose digits roll into place inside <Seen>. Without motion it just stands there. */
export function Odometer({
  value,
  className,
}: {
  value: string;
  className?: string;
}) {
  return (
    <span className={`tabular-nums ${className ?? ""}`}>
      <span className="sr-only">{value}</span>
      <span aria-hidden>
        {[...value].map((c, i) =>
          /\d/.test(c) ? (
            <span
              key={i}
              className="digit"
              style={{ "--d": c, "--i": i } as React.CSSProperties}
            >
              <span>{"0\n1\n2\n3\n4\n5\n6\n7\n8\n9"}</span>
            </span>
          ) : (
            c
          ),
        )}
      </span>
    </span>
  );
}
