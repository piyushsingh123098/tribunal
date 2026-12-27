/** On every page, always in view. */
export function Disclaimer() {
  return (
    <p
      data-ground="dark"
      className="disclaimer fixed inset-x-0 bottom-0 z-30 bg-ink px-4 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] text-center text-micro text-quiet"
    >
      Educational research tool, not investment advice.
    </p>
  );
}
