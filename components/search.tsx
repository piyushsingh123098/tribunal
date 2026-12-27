"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import type { Stance } from "@/lib/agents/schemas";
import { Pulse } from "./pulse";

export type Listing = { symbol: string; name: string; stance?: Stance };

const OPEN = "tribunal:search";
const SearchPalette = dynamic(() => import("./search-palette"), {
  ssr: false,
  loading: () => (
    <span
      role="status"
      className="fixed inset-x-4 top-[12vh] z-40 mx-auto flex h-16 max-w-xl items-center justify-center rounded-lg bg-white text-ink"
    >
      <span className="sr-only">Opening the search</span>
      <Pulse />
    </span>
  ),
});

const Glass = () => (
  <svg aria-hidden viewBox="0 0 16 16" className="size-4 shrink-0">
    <path
      d="M7 12.5a5.5 5.5 0 1 1 0-11 5.5 5.5 0 0 1 0 11Zm4-1.5 3.5 3.5"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
    />
  </svg>
);

const Keys = () => (
  <kbd className="rounded-sm border border-current/30 px-1.5 py-0.5 text-micro">
    Ctrl K
  </kbd>
);

/** The header's search button. Holds the palette, loaded the first time it opens. */
export function Search({ stocks }: { stocks: Listing[] }) {
  const [open, setOpen] = useState(false);
  const [used, setUsed] = useState(false);
  useEffect(() => {
    const show = () => {
      setUsed(true);
      setOpen(true);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== "k" || !(e.metaKey || e.ctrlKey)) return;
      e.preventDefault();
      show();
    };
    window.addEventListener(OPEN, show);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener(OPEN, show);
      window.removeEventListener("keydown", onKey);
    };
  }, []);
  return (
    <>
      <button
        type="button"
        onClick={openSearch}
        aria-haspopup="dialog"
        aria-label="Search for a stock"
        className="flex h-10 items-center gap-2.5 rounded-full border border-fg/40 px-3 text-small transition-colors hover:border-fg md:px-4"
      >
        <Glass />
        <span className="hidden items-center gap-3 md:flex">
          Search <Keys />
        </span>
      </button>
      {used && (
        <SearchPalette
          stocks={stocks}
          open={open}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

const openSearch = () => window.dispatchEvent(new Event(OPEN));

/** Looks like a field, opens the palette. */
export function SearchField() {
  return (
    <button
      type="button"
      data-ground="light"
      onClick={openSearch}
      aria-haspopup="dialog"
      className="group flex w-full max-w-md items-center gap-3 rounded-full bg-white py-2 pr-2 pl-5 text-left text-body text-quiet"
    >
      <Glass />
      <span className="flex-1">Try DMART or Infosys</span>
      <span className="rounded-full bg-ink px-5 py-2.5 text-small font-medium text-white transition-colors group-hover:bg-royal">
        Find a trial
      </span>
    </button>
  );
}
