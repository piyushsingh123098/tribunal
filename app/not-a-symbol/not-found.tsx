import { CourtLink } from "@/components/court-link";
import { Notice } from "@/components/notice";
import { SearchField } from "@/components/search";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

export default function NotASymbol() {
  return (
    <>
      <main>
        <Notice
          header={<SiteHeader />}
          title="That can't be an NSE symbol"
          statue="bear"
        >
          <p>
            Symbols use letters, digits, &amp; and -, like M&amp;M or
            BAJAJ-AUTO. Search by company name, or see the{" "}
            <CourtLink
              href="/#docket"
              title="The docket"
              className="underline underline-offset-4"
            >
              fifteen companies
            </CourtLink>{" "}
            on the docket.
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
