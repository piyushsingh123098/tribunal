import type { Metadata } from "next";
import { Out, SmallPrint } from "@/components/small-print";
import { CONTACT } from "@/lib/site";

export const metadata: Metadata = {
  title: "Terms, Tribunal",
  description:
    "Tribunal is for education and research only. It isn't investment advice, its AI can be wrong, and its data can be late.",
  alternates: { canonical: "/terms" },
};

export default function TermsPage() {
  return (
    <SmallPrint
      title="Terms"
      lead="Tribunal is a project for learning, not a service to invest by. By using it you accept what follows."
      updated="27 December 2026"
      parts={[
        [
          "Education and research only",
          <p key="purpose">
            The site shows how AI models argue over public data. Nothing on it
            is investment advice, or an offer or invitation to trade. The words
            Favourable, Neutral and Cautious describe how an argument came out.
            They don&apos;t tell you what to do with a share.
          </p>,
        ],
        [
          "Not registered with SEBI",
          <p key="sebi">
            Tribunal and the person behind it aren&apos;t registered with the
            Securities and Exchange Board of India as a research analyst or an
            investment adviser. Before you make a decision about money, speak to
            someone who is.
          </p>,
        ],
        [
          "The AI can be wrong",
          <p key="ai">
            The arguments and verdicts are written by language models. Code
            checks them against the evidence and marks what fails, but mistakes
            survive, and the same stock can get another verdict on another day.
          </p>,
        ],
        [
          "The data can be late or wrong",
          <p key="data">
            Prices, accounts and headlines come from others, and bank figures
            are entered by hand. They can be delayed, incomplete or inaccurate.
            Check anything that matters against the company&apos;s own filings.
          </p>,
        ],
        [
          "Live trials are limited",
          <p key="limit">
            The site runs on free allowances. Only a few live trials can be held
            each day, and fewer by one visitor. What is left is shown beside the
            button. The limits can change, a trial can fail, and the site can be
            down. Please don&apos;t try to get around the limits or use the site
            as a data feed.
          </p>,
        ],
        [
          "No liability",
          <p key="liability">
            The site is free and comes as it is, without any promise that it is
            right, complete or available. As far as the law allows, nobody
            behind it is liable for a loss that comes from using it or relying
            on it.
          </p>,
        ],
        [
          "Names and links",
          <p key="names">
            Company names belong to their owners. Tribunal has no connection
            with those companies, with the National Stock Exchange, or with the
            sites it links to.
          </p>,
        ],
        [
          "Questions",
          <p key="contact">
            Ask on <Out href={CONTACT.github}>GitHub</Out> or{" "}
            <Out href={CONTACT.linkedin}>LinkedIn</Out>. If these terms change,
            the date at the top changes too.
          </p>,
        ],
      ]}
    />
  );
}
