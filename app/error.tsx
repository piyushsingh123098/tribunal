"use client";

import Link from "next/link";
import { useEffect } from "react";
import { Notice } from "@/components/notice";
import { Retry } from "@/components/retry";

export default function ErrorPage({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => console.error(error), [error]);
  return (
    <main>
      <Notice
        // The real header reads the database, which may be what broke.
        header={
          <div className="mx-auto max-w-7xl px-4 pt-5 md:px-8">
            <Link href="/" className="inline-block py-2 text-lead tight">
              Tribunal
            </Link>
          </div>
        }
        title="The court had to adjourn"
        statue="judge"
      >
        <p>
          Something went wrong while this page was being put together. Nothing
          is lost: reports are stored before they are shown.
        </p>
        <Retry onRetry={retry} />
      </Notice>
    </main>
  );
}
