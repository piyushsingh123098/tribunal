import type { MetadataRoute } from "next";
import { SHOWCASE_SYMBOLS } from "@/lib/data/showcase";
import { siteUrl } from "@/lib/site";
import { loadDocket } from "@/lib/view/docket";

/** The landing page, the method, the small print and the showcase stocks, dated by their data. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const entries = (await loadDocket())?.entries ?? [];
  const at = (path: string) => new URL(path, siteUrl()).href;
  const dated = SHOWCASE_SYMBOLS.map((symbol) => ({
    url: at(`/stock/${symbol}`),
    lastModified: entries.find((e) => e.symbol === symbol)?.verdict?.asOf,
  }));
  const newest = dated
    .flatMap((d) => d.lastModified ?? [])
    .sort()
    .at(-1);
  return [
    { url: at("/"), lastModified: newest },
    { url: at("/method") },
    { url: at("/privacy") },
    { url: at("/terms") },
    ...dated,
  ];
}
