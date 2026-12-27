import { notFound } from "next/navigation";

/**
 * Where the proxy sends symbols that can't exist. This page is rendered ahead of
 * time, so notFound() still sets the 404 status. A stock's page can't: its
 * shell is on the way, with a 200, before the symbol is looked at.
 */
export default function NotASymbolPage(): never {
  notFound();
}
