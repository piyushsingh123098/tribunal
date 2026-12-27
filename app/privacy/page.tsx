import type { Metadata } from "next";
import { Out, SmallPrint } from "@/components/small-print";
import { CONTACT } from "@/lib/site";

export const metadata: Metadata = {
  title: "Privacy, Tribunal",
  description:
    "What Tribunal stores about its visitors, for how long, and which services it uses. No accounts, no cookies.",
  alternates: { canonical: "/privacy" },
};

/** Who gets what. Each one appears because the site really talks to it. */
const SERVICES = [
  [
    "Vercel",
    "Serves the pages. Like any web host, it sees your address and keeps short-lived logs.",
  ],
  [
    "Supabase",
    "Holds the database. On a stock's page your browser asks it directly whether a trial is on, so it sees your address too.",
  ],
  [
    "GitHub",
    "Runs the trials. It gets the number of the trial, and nothing about you.",
  ],
  [
    "Groq and Google Gemini",
    "Run the language models. They get the company's figures and headlines, and nothing about you.",
  ],
  [
    "Yahoo Finance",
    "Supplies prices, accounts and the search by company name. Our server asks it, so it gets the words you search for but not your address.",
  ],
  [
    "Google News",
    "Supplies the headlines. Our server fetches them. If you open one, you go to Google News and then to the publisher, and their rules apply.",
  ],
] as const;

export default function PrivacyPage() {
  return (
    <SmallPrint
      title="Privacy"
      lead="No accounts, no cookies, no adverts. The site keeps as little about you as it can, and not for long."
      updated="27 December 2026"
      parts={[
        [
          "What is stored about you",
          <>
            <p>
              Your IP address is never stored. Live trials are limited to a few
              a day for each visitor, so when you start one, your address and
              the date are turned into a code with a secret key. The code
              can&apos;t be turned back into your address without that key, and
              it changes every day.
            </p>
            <p>
              The code of a trial is deleted within two days. Searching by
              company name and pressing the button also count requests per
              minute under such a code, to stop abuse. Those counts are deleted
              within two hours.
            </p>
          </>,
        ],
        [
          "What everyone can see",
          <p key="public">
            Which stock is on trial, when the trial started, and its report. Not
            who asked for it.
          </p>,
        ],
        [
          "Cookies",
          <p key="cookies">
            None. The site doesn&apos;t use your browser&apos;s storage to
            recognise you either, which is why there is no cookie banner.
          </p>,
        ],
        [
          "Counting visits",
          <p key="visits">
            Vercel Web Analytics counts page views without cookies: the page,
            the site you came from, your country, and the kind of device and
            browser. Visitors can&apos;t be followed from one day to the next.{" "}
            <Out href="https://vercel.com/docs/analytics/privacy-policy">
              How Vercel does it
            </Out>
            .
          </p>,
        ],
        [
          "Notifications",
          <p key="notifications">
            During a trial you can ask to be told when the verdict is in. Your
            browser asks for your permission, and the open page shows the
            notification itself. Nothing is stored or sent anywhere. You can
            take the permission back in your browser&apos;s settings.
          </p>,
        ],
        [
          "Services the site uses",
          <dl key="services">
            {SERVICES.map(([name, what]) => (
              <div
                key={name}
                className="grid gap-x-6 gap-y-1 border-t border-rule py-4 first:border-t-0 first:pt-0 sm:grid-cols-[8rem_1fr]"
              >
                <dt className="font-medium">{name}</dt>
                <dd>{what}</dd>
              </div>
            ))}
          </dl>,
        ],
        [
          "Questions",
          <p key="contact">
            Ask on <Out href={CONTACT.github}>GitHub</Out> or{" "}
            <Out href={CONTACT.linkedin}>LinkedIn</Out>. The code is public, so
            you can also{" "}
            <Out href={CONTACT.code}>check all of this yourself</Out>.
          </p>,
        ],
      ]}
    />
  );
}
