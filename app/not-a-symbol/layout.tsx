import type { Metadata } from "next";

// Here because notFound() throws the page's own away.
export const metadata: Metadata = {
  title: "Not a stock, Tribunal",
  description:
    "This can't be an NSE symbol. Symbols use letters, digits, & and -. Search by company name instead.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
