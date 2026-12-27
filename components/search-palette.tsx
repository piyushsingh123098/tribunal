"use client";

import { Command } from "cmdk";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { asCompanyQuery, normalizeTicker, symbolOf } from "@/lib/data/ticker";
import { announce } from "./crier";
import { Pulse } from "./pulse";
import type { Listing } from "./search";
import { useNameSearch } from "./use-name-search";

/** The typed text as an NSE symbol, or null if it can't be one. */
function asSymbol(text: string): string | null {
  try {
    return symbolOf(normalizeTicker(text));
  } catch {
    return null;
  }
}

export default function SearchPalette({
  stocks,
  open,
  onClose,
}: {
  stocks: Listing[];
  open: boolean;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const router = useRouter();
  useEffect(() => {
    const dialog = ref.current;
    if (!open || !dialog) return;
    dialog.showModal();
    // The dialog would focus cmdk's wrapper, where typing does nothing.
    input.current?.focus();
    // Also runs when Next hides this page to show another.
    return () => dialog.close();
  }, [open]);

  const typed = text.trim();
  const symbol = typed ? asSymbol(typed) : null;
  const wanted = (symbol ?? typed).toLowerCase();
  const found = stocks.filter((s) =>
    `${s.symbol} ${s.name}`.toLowerCase().includes(wanted),
  );
  const listed = (s: string) => stocks.some((x) => x.symbol === s);
  // The rest of the NSE, by name. A symbol on the docket needs no looking up.
  const matches = useNameSearch(
    open && !(symbol && listed(symbol)) ? asCompanyQuery(typed) : null,
  );
  const searching = matches === undefined;
  const elsewhere = (matches ?? []).filter((m) => !listed(m.symbol));
  // Waits for the names, or Enter on "bajaj" would open a stock called BAJAJ.
  const other =
    symbol &&
    !searching &&
    !listed(symbol) &&
    !elsewhere.some((m) => m.symbol === symbol);
  const go = (to: string) => {
    onClose();
    setText("");
    const href = `/stock/${encodeURIComponent(to)}`;
    announce(
      [...stocks, ...elsewhere].find((s) => s.symbol === to)?.name ?? to,
      href,
    );
    router.push(href, { transitionTypes: ["court"] });
  };
  const row =
    "flex cursor-pointer items-center justify-between gap-4 rounded-md px-3 py-3 data-[selected=true]:bg-paper";

  return (
    <dialog
      ref={ref}
      data-ground="light"
      aria-label="Search for a stock"
      onClose={(e) => !e.currentTarget.open && onClose()}
      // A click on the dialog itself is a click on its backdrop.
      onClick={(e) => e.target === e.currentTarget && onClose()}
      className="palette mx-auto mt-[12vh] w-[calc(100vw-2rem)] max-w-xl rounded-lg bg-white text-fg backdrop:bg-ink/70"
    >
      <Command shouldFilter={false} label="Search for a stock" loop>
        <div className="border-b border-rule px-5">
          <Command.Input
            ref={input}
            value={text}
            onValueChange={setText}
            placeholder="Company or NSE symbol"
            className="h-16 w-full bg-transparent text-lead outline-none placeholder:text-quiet"
          />
        </div>
        <Command.List className="max-h-[50vh] overflow-y-auto p-2">
          {!found.length && !elsewhere.length && !other && !searching && (
            <p role="status" className="px-3 py-6 text-body">
              {matches === null
                ? "Names can't be looked up right now."
                : `No NSE company found for “${typed}”.`}{" "}
              <span className="text-quiet">
                Try its NSE symbol, like M&amp;M or BAJAJ-AUTO.
              </span>
            </p>
          )}
          {found.length > 0 && (
            <Command.Group
              heading={
                <p className="px-3 pt-2 pb-1 text-micro text-quiet">
                  On the docket
                </p>
              }
            >
              {found.map((s) => (
                <Command.Item
                  key={s.symbol}
                  value={s.symbol}
                  onSelect={() => go(s.symbol)}
                  className={row}
                >
                  <span>
                    <span className="block text-body font-medium">
                      {s.name}
                    </span>
                    <span className="figures text-micro text-quiet">
                      {s.symbol}
                    </span>
                  </span>
                  <span
                    className={
                      s.stance
                        ? "font-display text-lead"
                        : "text-small text-quiet"
                    }
                  >
                    {s.stance ?? "Awaiting trial"}
                  </span>
                </Command.Item>
              ))}
            </Command.Group>
          )}
          {elsewhere.length > 0 && (
            <Command.Group
              heading={
                <p className="px-3 pt-2 pb-1 text-micro text-quiet">
                  Elsewhere on the NSE
                </p>
              }
            >
              {elsewhere.map((m) => (
                <Command.Item
                  key={m.symbol}
                  value={m.symbol}
                  onSelect={() => go(m.symbol)}
                  className={row}
                >
                  <span>
                    <span className="block text-body font-medium">
                      {m.name}
                    </span>
                    <span className="figures text-micro text-quiet">
                      {m.symbol}
                    </span>
                  </span>
                  <span className="shrink-0 text-small text-quiet">
                    Not on the docket
                  </span>
                </Command.Item>
              ))}
            </Command.Group>
          )}
          {searching && (
            <p
              role="status"
              className="flex items-center gap-3 px-3 py-4 text-small text-quiet"
            >
              Searching the NSE <Pulse />
            </p>
          )}
          {other && (
            <Command.Item
              value={`other-${symbol}`}
              onSelect={() => go(symbol)}
              className={row}
            >
              <span className="text-body">
                Look up <span className="figures">{symbol}</span>
              </span>
              <span className="text-small text-quiet">Not on the docket</span>
            </Command.Item>
          )}
        </Command.List>
        <p className="flex gap-4 border-t border-rule px-5 py-3 text-micro text-quiet pointer-coarse:hidden">
          <span>↑ ↓ to move</span>
          <span>Enter to open</span>
          <span>Esc to close</span>
        </p>
      </Command>
    </dialog>
  );
}
