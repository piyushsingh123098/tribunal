import { CONTACT } from "@/lib/site";
import { CourtLink } from "./court-link";

const ART = [
  ["Bull", "The Met", "https://www.metmuseum.org/art/collection/search/205161"],
  ["Bear", "Cleveland Museum of Art", "https://clevelandart.org/art/1947.576"],
  [
    "Judge",
    "The Met",
    "https://www.metmuseum.org/art/collection/search/248311",
  ],
] as const;

const link =
  "inline-block py-0.5 underline decoration-fg/40 underline-offset-4 hover:decoration-fg";

export function SiteFooter() {
  return (
    <footer
      data-ground="dark"
      className="relative isolate mt-28 overflow-hidden bg-ink"
    >
      <div
        className="dots"
        style={
          {
            "--fade": "linear-gradient(to top, #000, transparent 70%)",
          } as React.CSSProperties
        }
      />
      <div className="mx-auto grid max-w-7xl gap-12 px-4 pt-20 pb-24 text-small md:grid-cols-4 md:px-8">
        <p className="text-title tight md:col-span-2">
          Educational research tool,
          <br />
          not investment advice.
        </p>
        <ul className="grid content-start gap-3">
          <li>
            <CourtLink href="/#docket" title="The docket" className={link}>
              The docket
            </CourtLink>
          </li>
          <li>
            <CourtLink
              href="/method"
              title="How a trial works"
              className={link}
            >
              How it works, in full
            </CourtLink>
          </li>
          <li>
            <a href={CONTACT.code} className={link}>
              Code on GitHub
            </a>
          </li>
          <li>
            <CourtLink href="/privacy" title="Privacy" className={link}>
              Privacy
            </CourtLink>
          </li>
          <li>
            <CourtLink href="/terms" title="Terms" className={link}>
              Terms
            </CourtLink>
          </li>
          <li className="mt-3 text-quiet">Contact</li>
          {[
            ["GitHub", CONTACT.github],
            ["LinkedIn", CONTACT.linkedin],
          ].map(([text, href]) => (
            <li key={text}>
              <a href={href} className={link}>
                {text}
              </a>
            </li>
          ))}
        </ul>
        <div className="text-quiet">
          <p>Sculptures, all in the public domain (CC0):</p>
          <ul className="mt-3 grid gap-2">
            {ART.map(([what, where, href]) => (
              <li key={what}>
                <a href={href} className={link}>
                  {what}, {where}
                </a>
              </li>
            ))}
          </ul>
          <p className="mt-6">Prices from Yahoo Finance.</p>
        </div>
      </div>
      <p
        aria-hidden
        className="mb-6 text-center text-[24vw] leading-[0.8] font-medium tracking-tighter text-white/8 select-none md:-mb-6"
      >
        Tribunal
      </p>
    </footer>
  );
}
