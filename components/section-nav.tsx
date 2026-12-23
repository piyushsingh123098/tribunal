"use client";

import { useEffect, useState } from "react";

/** A floating bar that shows which part of the page you are in. */
export function SectionNav({
  links,
}: {
  links: readonly (readonly [id: string, text: string])[];
}) {
  const [here, setHere] = useState<string>();
  useEffect(() => {
    // The last part to have passed a line a third of the way down.
    const parts = links.flatMap(([id]) => document.getElementById(id) ?? []);
    const watcher = new IntersectionObserver(
      () => {
        const line = window.innerHeight / 3 + 1;
        const passed = parts.filter(
          (el) => el.getBoundingClientRect().top <= line,
        );
        setHere(passed.at(-1)?.id);
      },
      { rootMargin: "-33% 0px -66% 0px" },
    );
    for (const el of parts) watcher.observe(el);
    return () => watcher.disconnect();
  }, [links]);
  return (
    <nav
      aria-label="On this page"
      data-ground="dark"
      className="sticky top-3 z-20 mx-auto flex w-max max-w-[calc(100vw-1.5rem)] rounded-full border border-rule bg-ink p-1"
    >
      {links.map(([id, text]) => (
        <a
          key={id}
          href={`#${id}`}
          aria-current={here === id ? "true" : undefined}
          className={`rounded-full px-3 py-1.5 text-micro transition-colors duration-300 md:px-4 md:text-small ${here === id ? "bg-white text-ink" : "hover:bg-white/15"}`}
        >
          {text}
        </a>
      ))}
    </nav>
  );
}
