import type { Quota } from "./claim";

/** What is left of today's trials, in two lines short enough to sit beside the button. */
export function quotaLines(quota: Quota, now = Date.now()): string[] {
  if (!quota.open) return ["Live trials are closed right now."];
  const { day, visitor, resetsAt } = quota;
  const hours = (Date.parse(resetsAt) - now) / 3_600_000;
  const wait =
    hours < 1
      ? "in under 1 hour"
      : hours < 1.5
        ? "in 1 hour"
        : `in ${Math.round(hours)} hours`;
  return [
    `${day.left} of ${day.limit} live trials left today${day.left ? `, ${visitor.left} for you` : ""}.`,
    `Resets at midnight IST, ${wait}.`,
  ];
}
