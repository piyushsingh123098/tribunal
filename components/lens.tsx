"use client";

import { useEffect, useRef } from "react";

/** Tells its CSS where the pointer is (--x, --y) and leans a little towards it. */
export function Lens({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const move = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const box = el.getBoundingClientRect();
      if (box.bottom < 0) return;
      el.style.setProperty("--x", `${e.clientX - box.left}px`);
      el.style.setProperty("--y", `${e.clientY - box.top}px`);
      if (still) return;
      const lean = (e.clientX / window.innerWidth - 0.5) * -14;
      el.style.translate = `${lean}px 0`;
    };
    window.addEventListener("pointermove", move, { passive: true });
    return () => window.removeEventListener("pointermove", move);
  }, []);
  return (
    <div
      ref={ref}
      aria-hidden
      className={`transition-[translate] duration-700 ease-out ${className ?? ""}`}
    >
      {children}
    </div>
  );
}
