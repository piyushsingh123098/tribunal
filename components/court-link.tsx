"use client";

import Link from "next/link";
import { useState } from "react";
import { announce } from "./crier";

/** Mark the tile that opens into the next page's header. There can be only one. */
function open(link: HTMLElement | null) {
  for (const old of document.querySelectorAll("[data-opening]"))
    old.removeAttribute("data-opening");
  link?.closest("[data-case]")?.setAttribute("data-opening", "");
}

/**
 * A link to another page of the site, with the page transition. With `opens`,
 * the [data-case] element around it, or the link itself, grows into the header
 * of the stock's page.
 */
export function CourtLink({
  title,
  opens = false,
  href,
  ...rest
}: Omit<React.ComponentProps<typeof Link>, "title" | "href"> & {
  href: string;
  /** The next page's title, shown on the way. */
  title: string;
  opens?: boolean;
}) {
  // The whole page is fetched once a visitor reaches for the link, not before.
  const [near, setNear] = useState(false);
  const reach = () => setNear(true);
  return (
    <Link
      {...rest}
      href={href}
      prefetch={near ? true : null}
      onPointerEnter={reach}
      onPointerDown={reach}
      onFocus={reach}
      transitionTypes={[opens ? "case" : "court"]}
      onClick={(e) => opens && open(e.currentTarget)}
      onNavigate={() => announce(title, href)}
    />
  );
}
