import Link from "next/link";
import { SearchField } from "@/components/search";
import { SiteHeader } from "@/components/site-header";

export default function NotOnTheDocket() {
  return (
    <div data-ground="dark" className="min-h-screen sky">
      <SiteHeader />
      <div className="mx-auto max-w-7xl px-4 pt-28 md:px-8">
        <h1 className="max-w-2xl text-head tight md:text-display">
          This stock isn&apos;t on the docket
        </h1>
        <p className="mt-6 max-w-md text-lead">
          There is no data for it here. Search for another, or see the{" "}
          <Link href="/#docket" className="underline underline-offset-4">
            fifteen companies
          </Link>{" "}
          that are.
        </p>
        <div className="mt-8">
          <SearchField />
        </div>
      </div>
    </div>
  );
}
