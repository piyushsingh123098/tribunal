"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Pulse } from "./pulse";

/** Asks the server for the page again, or does what the caller says. */
export function Retry({ onRetry }: { onRetry?: () => void }) {
  const router = useRouter();
  const [trying, start] = useTransition();
  return (
    <button
      type="button"
      disabled={trying}
      onClick={() => start(() => (onRetry ? onRetry() : router.refresh()))}
      className="mt-8 rounded-full bg-white px-6 py-3.5 text-body font-medium text-ink transition-colors hover:bg-sky disabled:cursor-wait disabled:opacity-70"
    >
      {trying ? (
        <span className="flex items-center gap-3">
          Trying again <Pulse />
        </span>
      ) : (
        "Try again"
      )}
    </button>
  );
}
