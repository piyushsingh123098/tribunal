import Link from "next/link";

// Placeholder until Phase 4, Step 3 builds the real landing page.
export default function Home() {
  return (
    <main
      data-ground="dark"
      className="flex flex-1 flex-col justify-center px-4 py-24 sky md:px-16"
    >
      <h1 className="text-display tight">Tribunal</h1>
      <p className="mt-4 text-lead">
        Bull argues. Bear objects. Judge weighs the evidence.
      </p>
      <p className="mt-8 flex gap-2">
        {["IEX", "ICICIBANK", "DMART"].map((s) => (
          <Link
            key={s}
            href={`/stock/${s}`}
            className="rounded-full bg-white px-5 py-2.5 text-small font-medium text-ink"
          >
            {s}
          </Link>
        ))}
      </p>
    </main>
  );
}
