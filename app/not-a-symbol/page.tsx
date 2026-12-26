import type { Metadata } from "next";
import { notFound } from "next/navigation";

export const metadata: Metadata = { title: "Not a stock, Tribunal" };

/**
 * Where the proxy sends symbols that can't exist. This page is rendered ahead of
 * time, so notFound() still sets the 404 status. A stock's page can't: its
 * shell is on the way, with a 200, before the symbol is looked at.
 */
export default function NotASymbolPage(): never {
  notFound();
}
