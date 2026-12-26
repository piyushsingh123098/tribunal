import type { Factor } from "./report";

/** "2026-12-22" as "22 Dec 2026"; anything else ("FY26") as it is. */
export function day(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** Rupees with Indian commas: "₹1,82,340.50". */
export const rupees = (n: number) =>
  `₹${n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** A company's name as people say it, without "Limited". */
export const shortName = (name: string) =>
  name.replace(/\s+(?:Limited|Ltd\.?)$/i, "");

/** Did the Judge weigh every argument, or only the ones it picked (before v9.3)? */
export const weighsAll = (factors: Factor[]) =>
  factors.some((f) => f.argument !== undefined);
