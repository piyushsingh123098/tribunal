"use client";

import { useEffect, useState } from "react";
import type { Quota } from "@/lib/live/claim";
import { quotaLines } from "@/lib/live/quota-lines";

/** What is left of today's trials, in lines. `asked` changes after each request. */
export function useTrialsLeft(asked: unknown): string[] {
  const [lines, setLines] = useState<string[]>([]);
  useEffect(() => {
    let gone = false;
    // Without it the button still works, and says so itself when none are left.
    fetch("/api/trials-left")
      .then((res) => (res.ok ? (res.json() as Promise<Quota>) : null))
      .then((quota) => !gone && quota && setLines(quotaLines(quota)))
      .catch(() => {});
    return () => {
      gone = true;
    };
  }, [asked]);
  return lines;
}

/** Beside the button. */
export function TrialsLeft({ lines }: { lines: string[] }) {
  return (
    // Holds its two lines from the start, so nothing moves when they arrive.
    <p
      role="note"
      aria-label="Trials left today"
      className="min-h-[2lh] w-full text-small sm:w-auto sm:flex-1"
    >
      {lines.map((line) => (
        <span key={line} className="block">
          {line}
        </span>
      ))}
    </p>
  );
}
