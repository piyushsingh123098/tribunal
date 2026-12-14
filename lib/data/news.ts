import { createHash } from "node:crypto";
import { XMLParser } from "fast-xml-parser";
import { FetchFailedError } from "./errors";
import {
  collapseNearDuplicates,
  irrelevanceReason,
  isNearDuplicate,
} from "./news-filter";
import { withRetry } from "./retry";

export type RawNewsItem = {
  headline: string; // title with the " - Source" suffix removed
  source: string;
  url: string;
  publishedAt: Date;
};

export type NewsItemWithHash = RawNewsItem & {
  titleHash: string;
  /** Outlets that carried the same story in this batch (near-duplicates collapsed). */
  sourcesCount: number;
};

/** Which stock the news is for: drives the headline relevance filter. */
export type NewsCompany = { symbol: string; name?: string | null };

/** Recently stored headlines, so a rewrite of an old story is not stored again. */
export type StoredHeadline = { headline: string; publishedAt: Date };

export const NEWS_MAX_AGE_DAYS = 30;
export const NEWS_MAX_ITEMS = 25;

/** Drop legal suffixes so the exact-phrase query matches how media name the company. */
export function companyQueryName(name: string): string {
  return name
    .replace(/\s+(limited|ltd\.?)$/i, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function googleNewsUrl(companyName: string): string {
  const q = `"${companyQueryName(companyName)}" stock OR shares`;
  return `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=en-IN&gl=IN&ceid=IN:en`;
}

/** Remove a trailing " - Source" (Google News appends the publisher to every title). */
export function stripSourceSuffix(title: string, source: string): string {
  const t = title.trim();
  if (source) {
    const suffix = ` - ${source.trim()}`;
    if (t.toLowerCase().endsWith(suffix.toLowerCase()))
      return t.slice(0, -suffix.length).trim();
  }
  return t;
}

/** Lowercase, drop the source suffix, strip punctuation, collapse whitespace. */
export function normalizeTitle(title: string, source = ""): string {
  return stripSourceSuffix(title, source)
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "") // accents
    .replace(/[^\p{L}\p{N}\s]/gu, " ") // punctuation and symbols
    .replace(/\s+/g, " ")
    .trim();
}

export function titleHash(title: string, source = ""): string {
  return createHash("sha256")
    .update(normalizeTitle(title, source))
    .digest("hex")
    .slice(0, 32);
}

type XmlItem = {
  title?: unknown;
  link?: unknown;
  pubDate?: unknown;
  source?: unknown;
};

const text = (v: unknown): string => {
  if (typeof v === "string" || typeof v === "number") return String(v).trim();
  if (v && typeof v === "object" && "#text" in v)
    return text((v as { "#text": unknown })["#text"]);
  return "";
};

/** Parse a Google News RSS document. Items missing a title, link or valid date are skipped. */
export function parseGoogleNewsRss(xml: string): RawNewsItem[] {
  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: "@_",
  });
  const doc: unknown = parser.parse(xml);
  const channel = (
    doc as { rss?: { channel?: { item?: XmlItem | XmlItem[] } } }
  )?.rss?.channel;
  if (!channel) throw new Error("Not an RSS document");
  const raw = channel.item;
  const items = raw === undefined ? [] : Array.isArray(raw) ? raw : [raw];

  const out: RawNewsItem[] = [];
  for (const it of items) {
    const title = text(it.title);
    const url = text(it.link);
    const source = text(it.source);
    const publishedAt = new Date(text(it.pubDate));
    if (!title || !url || Number.isNaN(publishedAt.getTime())) continue;
    out.push({
      headline: stripSourceSuffix(title, source),
      source: source || "Unknown",
      url,
      publishedAt,
    });
  }
  return out;
}

/**
 * Keep items from the last `maxAgeDays`, newest first, drop duplicate titles
 * (same normalised headline from different outlets/URLs) and cap at `maxItems`.
 * `seenHashes` lets callers skip titles already stored. With `company`, also
 * drop listing pages, tip lists and headlines not about the company, collapse
 * near-duplicate rewrites (earliest kept, `sourcesCount` = outlets) and skip
 * rewrites of `storedHeadlines`.
 */
export function filterAndDedupe(
  items: RawNewsItem[],
  {
    now = new Date(),
    maxAgeDays = NEWS_MAX_AGE_DAYS,
    maxItems = NEWS_MAX_ITEMS,
    seenHashes = new Set<string>(),
    company,
    storedHeadlines = [],
  }: {
    now?: Date;
    maxAgeDays?: number;
    maxItems?: number;
    seenHashes?: Set<string>;
    company?: NewsCompany;
    storedHeadlines?: StoredHeadline[];
  } = {},
): NewsItemWithHash[] {
  const cutoff = now.getTime() - maxAgeDays * 86_400_000;
  const seen = new Set(seenHashes);
  const seenUrls = new Set<string>();
  const out: (RawNewsItem & { titleHash: string })[] = [];
  const sorted = [...items].sort(
    (a, b) => b.publishedAt.getTime() - a.publishedAt.getTime(),
  );
  for (const it of sorted) {
    const t = it.publishedAt.getTime();
    if (t < cutoff || t > now.getTime() + 86_400_000) continue;
    const hash = titleHash(it.headline, it.source);
    if (seen.has(hash) || seenUrls.has(it.url)) continue;
    seen.add(hash);
    seenUrls.add(it.url);
    if (company && irrelevanceReason(it.headline, company)) continue;
    if (
      company &&
      storedHeadlines.some((s) => isNearDuplicate(s.headline, it.headline))
    )
      continue;
    out.push({ ...it, titleHash: hash });
  }
  const collapsed = company
    ? collapseNearDuplicates(out).kept
    : out.map((o) => ({ ...o, sourcesCount: 1 }));
  return collapsed.slice(0, maxItems);
}

/** Fetch, parse, filter and dedupe news for a company (10 s timeout, 2 retries). */
export async function fetchNews(
  companyName: string,
  opts: {
    now?: Date;
    seenHashes?: Set<string>;
    company?: NewsCompany;
    storedHeadlines?: StoredHeadline[];
  } = {},
): Promise<NewsItemWithHash[]> {
  const url = googleNewsUrl(companyName);
  const xml = await withRetry(
    async (signal) => {
      const res = await fetch(url, {
        signal,
        headers: { "User-Agent": "Mozilla/5.0 (compatible; TribunalBot/1.0)" },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.text();
    },
    { source: "google-news", operation: "rss" },
  );
  try {
    return filterAndDedupe(parseGoogleNewsRss(xml), opts);
  } catch (e) {
    throw new FetchFailedError("google-news", "parse", 1, { cause: e });
  }
}
