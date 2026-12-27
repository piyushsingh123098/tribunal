"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

/**
 * On phones, the button again at the bottom of the screen while the real one
 * is out of view. It sits on the disclaimer, which stays readable.
 */
export function ConveneBar({
  button,
  label,
  left,
  disabled,
  onPress,
}: {
  /** The real one. */
  button: React.RefObject<HTMLButtonElement | null>;
  label: string;
  /** What is left of today's trials, in one short line. */
  left?: string;
  disabled: boolean;
  onPress: () => void;
}) {
  const [away, setAway] = useState(false);
  useEffect(() => {
    const el = button.current;
    if (!el) return;
    const watcher = new IntersectionObserver(([entry]) =>
      setAway(!entry!.isIntersecting),
    );
    watcher.observe(el);
    return () => watcher.disconnect();
  }, [button]);
  if (!away) return null;
  return createPortal(
    <section
      aria-label="Start a trial"
      data-ground="dark"
      className="convene-bar fixed inset-x-0 bottom-[calc(2rem+env(safe-area-inset-bottom))] z-20 flex items-center justify-between gap-4 border-t border-rule bg-ink px-4 py-3 sm:hidden"
    >
      <p className="text-micro">{left}</p>
      <button
        type="button"
        onClick={onPress}
        disabled={disabled}
        className="shrink-0 rounded-full bg-white px-5 py-3 text-small font-medium text-ink disabled:opacity-70"
      >
        {label}
      </button>
    </section>,
    document.body,
  );
}
