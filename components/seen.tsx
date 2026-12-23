"use client";

import { useEffect, useRef, useState } from "react";

/** Starts the animations inside it (digits, stamp, drawn lines) once it is on screen. */
export function Seen({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const watcher = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        setSeen(true);
        watcher.disconnect();
      },
      { threshold: 0.25 },
    );
    watcher.observe(el);
    return () => watcher.disconnect();
  }, []);
  return (
    <div ref={ref} data-seen={seen} className={className}>
      {children}
    </div>
  );
}
