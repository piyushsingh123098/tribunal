import { SiteFooter } from "./site-footer";
import { SiteHeader } from "./site-header";

/** A page of plain text in short parts: privacy, terms. */
export function SmallPrint({
  title,
  lead,
  updated,
  parts,
}: {
  title: string;
  lead: string;
  updated: string;
  parts: readonly (readonly [heading: string, body: React.ReactNode])[];
}) {
  return (
    <>
      <main>
        <header
          data-ground="dark"
          className="bg-linear-to-b from-ink to-navy pb-16 text-fg md:pb-24"
        >
          <SiteHeader />
          <div className="mx-auto max-w-7xl px-4 pt-16 md:px-8 md:pt-24">
            <h1 className="text-head tight md:text-display">{title}</h1>
            <p className="mt-6 max-w-xl text-lead">{lead}</p>
            <p className="mt-6 text-small text-quiet">Last changed {updated}</p>
          </div>
        </header>
        <div className="mx-auto max-w-7xl px-4 pt-12 md:px-8 md:pt-20">
          {parts.map(([heading, body]) => (
            <section
              key={heading}
              className="grid gap-x-5 gap-y-3 border-t border-rule py-8 md:grid-cols-3"
            >
              <h2 className="text-lead tight">{heading}</h2>
              <div className="grid max-w-prose gap-4 text-body md:col-span-2">
                {body}
              </div>
            </section>
          ))}
        </div>
      </main>
      <SiteFooter />
    </>
  );
}

const LINK =
  "underline decoration-fg/40 underline-offset-4 hover:decoration-fg";

/** A link out of the small print. */
export function Out({ href, children }: { href: string; children: string }) {
  return (
    <a href={href} className={LINK}>
      {children}
    </a>
  );
}
