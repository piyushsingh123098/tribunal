import type { Metadata } from "next";
import { CourtLink } from "@/components/court-link";
import { Notice } from "@/components/notice";
import { SearchField } from "@/components/search";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

export const metadata: Metadata = {
  title: "Page not found, Tribunal",
  description:
    "This address isn't in the court's records. Look up any NSE stock, or go back to the docket.",
};

export default function NotFound() {
  return (
    <>
      <main>
        <Notice
          header={<SiteHeader />}
          title="No such page in the court's records"
          statue="bear"
        >
          <p>
            The address may be mistyped, or the page has moved. Look up a stock,
            or go back to the{" "}
            <CourtLink
              href="/#docket"
              title="The docket"
              className="underline underline-offset-4"
            >
              docket
            </CourtLink>
            .
          </p>
          <div className="mt-8">
            <SearchField />
          </div>
        </Notice>
      </main>
      <SiteFooter />
    </>
  );
}
