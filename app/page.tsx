// Phase 0 placeholder: proves fonts and colour tokens work. Real pages come later.
export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 bg-ink px-6 py-24">
      <h1 className="font-display text-7xl text-marble">Tribunal</h1>
      <p className="font-sans text-lg text-marble/80">
        Bull argues. Bear objects. Judge weighs the evidence.
      </p>
      <p className="font-mono text-3xl text-judge tabular-nums">₹1,82,340 Cr</p>
      <div className="flex gap-3" aria-label="Palette">
        <span className="size-8 rounded-sm bg-navy" title="navy" />
        <span className="size-8 rounded-sm bg-marble" title="marble" />
        <span className="size-8 rounded-sm bg-bull" title="bull" />
        <span className="size-8 rounded-sm bg-bear" title="bear" />
        <span className="size-8 rounded-sm bg-judge" title="judge" />
      </div>
      <p className="mt-8 text-sm text-marble/60">
        Educational research tool, not investment advice.
      </p>
    </main>
  );
}
