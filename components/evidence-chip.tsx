"use client";

import { useEffect, useId, useRef, useState } from "react";
import { day } from "@/lib/view/format";
import type { EvidenceItem } from "@/lib/view/report";

const KIND = { fact: "Fact", news: "Headline", note: "Data note" } as const;
const WIDTH = 288;
const MARGIN = 16;

/**
 * A citation. Hover or focus shows the source; a click goes to its row in the
 * evidence. On touch the first tap opens the card, which links to the row.
 */
export function EvidenceChip({
  id,
  item,
}: {
  id: string;
  item?: EvidenceItem;
}) {
  const chip = useRef<HTMLAnchorElement>(null);
  const card = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  const cardId = useId();

  useEffect(() => {
    const el = card.current;
    const anchor = chip.current;
    if (!open || !el || !anchor) return;
    el.showPopover();
    // Under the chip, inside the screen; above it when there is no room below.
    const box = anchor.getBoundingClientRect();
    const width = Math.min(WIDTH, window.innerWidth - 2 * MARGIN);
    const left = Math.min(box.left, window.innerWidth - width - MARGIN);
    const below = box.bottom + el.offsetHeight + MARGIN < window.innerHeight;
    el.style.width = `${width}px`;
    el.style.left = `${Math.max(MARGIN, left)}px`;
    el.style.top = `${below ? box.bottom : box.top - el.offsetHeight}px`;

    const close = () => setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    const onPress = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!el.contains(t) && !anchor.contains(t)) close();
    };
    window.addEventListener("scroll", close, { passive: true });
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onPress);
    return () => {
      window.removeEventListener("scroll", close);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onPress);
      el.hidePopover();
    };
  }, [open]);

  if (!item)
    return (
      <span className="rounded-sm border border-dashed border-rule px-1.5 py-1 figures text-micro text-quiet">
        {id}
      </span>
    );

  return (
    <span
      className="inline-block"
      onPointerEnter={(e) => e.pointerType === "mouse" && setOpen(true)}
      onPointerLeave={(e) => e.pointerType === "mouse" && setOpen(false)}
    >
      <a
        ref={chip}
        href={`#ev-${id}`}
        aria-describedby={open ? cardId : undefined}
        className="inline-block rounded-sm border border-fg/30 px-1.5 py-1 figures text-micro transition-colors hover:border-fg hover:bg-fg hover:text-(color:--flag)"
        onFocus={(e) =>
          e.currentTarget.matches(":focus-visible") && setOpen(true)
        }
        onBlur={(e) =>
          !card.current?.contains(e.relatedTarget) && setOpen(false)
        }
        onClick={(e) => {
          const { pointerType } = e.nativeEvent as PointerEvent;
          if (pointerType === "touch" && !open) {
            e.preventDefault();
            setOpen(true);
          } else setOpen(false);
        }}
      >
        {id}
      </a>
      <span
        ref={card}
        id={cardId}
        popover="manual"
        role="tooltip"
        data-ground="light"
        className="fixed inset-auto m-0 border-0 bg-transparent py-2 text-left"
      >
        <span className="block rounded-md border border-rule bg-white p-4 font-sans">
          <span className="flex justify-between text-micro text-quiet">
            <span>{KIND[item.kind]}</span>
            <span className="figures">{id}</span>
          </span>
          <span className="mt-2 block text-small">{item.label}</span>
          {item.value && (
            <span className="mt-1 block text-title tight tabular-nums">
              {item.value}
            </span>
          )}
          <span className="mt-3 block border-t border-rule pt-2 text-micro text-quiet">
            {item.source}, <span className="figures">{day(item.asOf)}</span>
          </span>
          <a
            href={`#ev-${id}`}
            onClick={() => setOpen(false)}
            className="mt-2 hidden text-micro underline underline-offset-4 pointer-coarse:inline-block"
          >
            See it in the evidence
          </a>
        </span>
      </span>
    </span>
  );
}
