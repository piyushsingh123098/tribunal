"use client";

import { useEffect, useState } from "react";
import type { Match } from "@/app/api/search/route";

/** Typing has stopped, probably. */
const PAUSE_MS = 250;
/** Longer than this and the symbol is quicker to type. */
const GIVE_UP_MS = 7000;

/** Answers already here, for as long as the page is open. */
const known = new Map<string, Match[]>();

/**
 * NSE companies matching the words typed: undefined while they are looked up,
 * null when that failed.
 */
export function useNameSearch(
  query: string | null,
): Match[] | null | undefined {
  const [failed, setFailed] = useState<string | null>(null);
  const [, setAnswered] = useState<string | null>(null);
  useEffect(() => {
    if (!query || known.has(query)) return;
    const stop = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(query)}`, {
          signal: AbortSignal.any([
            stop.signal,
            AbortSignal.timeout(GIVE_UP_MS),
          ]),
        });
        if (!res.ok) throw new Error(`search: HTTP ${res.status}`);
        known.set(query, (await res.json()) as Match[]);
        setAnswered(query);
      } catch {
        if (!stop.signal.aborted) setFailed(query);
      }
    }, PAUSE_MS);
    return () => {
      clearTimeout(timer);
      stop.abort();
      setFailed(null);
    };
  }, [query]);
  if (!query) return [];
  return known.get(query) ?? (failed === query ? null : undefined);
}
