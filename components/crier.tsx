"use client";

import { usePathname } from "next/navigation";
import { useLayoutEffect, ViewTransition } from "react";
import { Pulse } from "./pulse";

/** The page that was asked for, and its title. */
let called: { path: string; title: string } | null = null;

/** Say where a link leads, just before following it. */
export function announce(title: string, href: string) {
  const { pathname } = new URL(href, location.href);
  if (pathname === location.pathname) return;
  called = { path: pathname, title };
  document.documentElement.dataset.calling = "";
}

/**
 * "The court is called to order": the panel that sweeps over a page change and
 * the next page's title on it. Only ever seen inside a view transition, see
 * globals.css. If the next page is slow to come, a pulse says so.
 */
export function Crier() {
  const path = usePathname();
  const title = called?.path === path ? called.title : null;
  useLayoutEffect(() => {
    delete document.documentElement.dataset.calling;
  }, [path]);
  return (
    <div aria-hidden data-ground="dark">
      <p className="calling pill bg-ink text-fg">
        <Pulse />
      </p>
      <ViewTransition key={`panel ${path}`} enter="panel" default="none">
        <div className="crier-panel" />
      </ViewTransition>
      <ViewTransition key={`title ${path}`} enter="crier" default="none">
        <p className="crier-title font-display text-head md:text-display">
          {title}
        </p>
      </ViewTransition>
    </div>
  );
}
