import { Analytics } from "@vercel/analytics/next";
import type { Metadata, Viewport } from "next";
import {
  Hanken_Grotesk,
  Instrument_Serif,
  JetBrains_Mono,
} from "next/font/google";
import { Suspense } from "react";
import { Crier } from "@/components/crier";
import { Disclaimer } from "@/components/disclaimer";
import { siteUrl } from "@/lib/site";
import "./globals.css";

const display = Instrument_Serif({
  variable: "--font-instrument-serif",
  weight: "400",
  subsets: ["latin"],
});

const sans = Hanken_Grotesk({
  variable: "--font-hanken-grotesk",
  subsets: ["latin"],
});

const mono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  // The font has no ₹. Next's scaled Arial would draw it a third too big.
  adjustFontFallback: false,
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: siteUrl(),
  title: "Tribunal",
  description:
    "AI equity research for Indian stocks. Educational research tool, not investment advice.",
  // Each page's own title, description and picture are filled in by Next.
  openGraph: { siteName: "Tribunal", type: "website", locale: "en_IN" },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  themeColor: "#070b17",
  // So that the bars at the bottom know where a phone's own bar is.
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      // Page changes jump to the top; only links within a page glide.
      data-scroll-behavior="smooth"
      className={`${display.variable} ${sans.variable} ${mono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">
        {children}
        <Disclaimer />
        <Suspense fallback={null}>
          <Crier />
        </Suspense>
        {/* Counts visits without cookies. The script exists only on Vercel. */}
        {process.env.VERCEL && <Analytics />}
      </body>
    </html>
  );
}
