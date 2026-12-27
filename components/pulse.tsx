/** The site's one sign of waiting: a halftone dot that swells and dies away. */
export function Pulse({ className = "" }: { className?: string }) {
  return (
    <span aria-hidden className={`halftone ${className}`}>
      {[2, 1, 0, 1, 2].map((away, i) => (
        <span key={i} style={{ "--away": away } as React.CSSProperties} />
      ))}
    </span>
  );
}
