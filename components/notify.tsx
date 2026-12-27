"use client";

import { useState, useSyncExternalStore } from "react";

/** Set once the reader asks to be told, on this page only. */
let wanted = false;

/** A browser notification, if the reader asked for one and is looking elsewhere. */
export function announceVerdict(title: string) {
  if (!wanted) return;
  wanted = false;
  if (document.visibilityState === "visible" && document.hasFocus()) return;
  try {
    const note = new Notification(title, {
      body: "Educational research tool, not investment advice.",
      icon: "/favicon.ico",
    });
    note.onclick = () => {
      window.focus();
      note.close();
    };
  } catch {
    // The page itself still shows the verdict.
  }
}

/**
 * Phones only notify through a server's push, and put a page in the background
 * to sleep, so the promise couldn't be kept there.
 */
const canNotify = () =>
  "Notification" in window && !/Android/.test(navigator.userAgent);
const never = () => () => {};

const BUTTON =
  "rounded-full px-4 py-2.5 text-small transition-colors max-md:flex-1";

/** For coming back later: be told, or keep the address. */
export function ComeBack() {
  const able = useSyncExternalStore(never, canNotify, () => false);
  const [told, setTold] = useState<"" | "on" | "blocked">(wanted ? "on" : "");
  const [copied, setCopied] = useState<"" | "yes" | "no">("");

  const ask = async () => {
    // Asking again after a refusal only repeats the answer.
    const answer = await Notification.requestPermission();
    wanted = answer === "granted";
    setTold(wanted ? "on" : "blocked");
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(location.origin + location.pathname);
      setCopied("yes");
    } catch {
      setCopied("no");
    }
  };

  const says = [
    told === "on" && "We'll notify you. Keep this tab open.",
    told === "blocked" &&
      "Your browser blocks notifications from this site. You can allow them in its settings.",
    copied === "yes" && "Link copied.",
    copied === "no" && "Couldn't copy the link. Use the address bar instead.",
  ].filter((x) => typeof x === "string");
  return (
    <div className="max-md:w-full">
      <div className="flex flex-wrap gap-2">
        {able && told !== "on" && (
          <button
            type="button"
            onClick={ask}
            className={`${BUTTON} bg-white font-medium text-ink hover:bg-sky`}
          >
            Notify me when the verdict is in
          </button>
        )}
        <button
          type="button"
          onClick={copy}
          className={`${BUTTON} border border-fg/50 hover:border-fg`}
        >
          Copy link
        </button>
      </div>
      <p role="status" className="mt-2 text-small text-quiet empty:hidden">
        {says.join(" ")}
      </p>
    </div>
  );
}
