import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  companyQueryName,
  filterAndDedupe,
  googleNewsUrl,
  normalizeTitle,
  parseGoogleNewsRss,
  titleHash,
  type RawNewsItem,
} from "./news";

const xml = readFileSync(
  new URL("./__fixtures__/google-news.xml", import.meta.url),
  "utf8",
);
const NOW = new Date("2026-12-14T00:00:00Z");

describe("normalizeTitle", () => {
  it("strips the source suffix, punctuation and case", () => {
    expect(
      normalizeTitle(
        "IEX volumes rise 12% in November - Moneycontrol",
        "Moneycontrol",
      ),
    ).toBe("iex volumes rise 12 in november");
    expect(
      normalizeTitle(
        "IEX Volumes Rise 12% in November! - The Economic Times",
        "The Economic Times",
      ),
    ).toBe("iex volumes rise 12 in november");
  });

  it("keeps dashes that are part of the headline", () => {
    expect(
      normalizeTitle("Power demand - a seasonal story - Reuters", "Reuters"),
    ).toBe("power demand a seasonal story");
  });

  it("gives the same hash for the same story from two outlets", () => {
    expect(titleHash("IEX volumes rise 12% in November", "Moneycontrol")).toBe(
      titleHash("iex volumes RISE 12% in November!!", "The Economic Times"),
    );
  });
});

describe("parseGoogleNewsRss", () => {
  it("extracts headline, source, url and date; skips undated items", () => {
    const items = parseGoogleNewsRss(xml);
    expect(items).toHaveLength(5);
    expect(items[0]).toEqual({
      headline: "IEX volumes rise 12% in November",
      source: "Moneycontrol",
      url: "https://news.google.com/rss/articles/a1",
      publishedAt: new Date("2026-12-10T06:30:00Z"),
    });
  });

  it("rejects non-RSS input", () => {
    expect(() => parseGoogleNewsRss("<html></html>")).toThrow();
  });

  it("skips links that aren't web pages", () => {
    const item = (link: string) =>
      `<item><title>ITC gains - Mint</title><link>${link}</link><pubDate>Fri, 25 Dec 2026 06:00:00 GMT</pubDate></item>`;
    const items = parseGoogleNewsRss(
      `<rss><channel>${item("javascript:alert(1)")}${item("data:text/html,x")}${item("https://example.com/a")}</channel></rss>`,
    );
    expect(items.map((i) => i.url)).toEqual(["https://example.com/a"]);
  });
});

describe("filterAndDedupe", () => {
  const items = parseGoogleNewsRss(xml);

  it("drops old items and duplicate titles, newest first", () => {
    const out = filterAndDedupe(items, { now: NOW });
    expect(out.map((i) => i.url)).toEqual([
      "https://news.google.com/rss/articles/a6",
      "https://news.google.com/rss/articles/a3",
      "https://news.google.com/rss/articles/a2", // newer of the two duplicates wins
    ]);
  });

  it("skips titles already seen and caps the count", () => {
    const seen = new Set([
      titleHash("IEX shares fall after CERC market coupling order", "x"),
    ]);
    expect(filterAndDedupe(items, { now: NOW, seenHashes: seen })).toHaveLength(
      2,
    );
    expect(filterAndDedupe(items, { now: NOW, maxItems: 1 })).toHaveLength(1);
  });

  it("caps at 25 by default", () => {
    const many: RawNewsItem[] = Array.from({ length: 40 }, (_, i) => ({
      headline: `Story ${i}`,
      source: "S",
      url: `https://x/${i}`,
      publishedAt: new Date(NOW.getTime() - i * 3_600_000),
    }));
    expect(filterAndDedupe(many, { now: NOW })).toHaveLength(25);
  });
});

describe("query building", () => {
  it("drops legal suffixes and URL-encodes the query", () => {
    expect(companyQueryName("Indian Energy Exchange Limited")).toBe(
      "Indian Energy Exchange",
    );
    expect(companyQueryName("Jyothy Labs Ltd.")).toBe("Jyothy Labs");
    expect(companyQueryName("Dixon Technologies (India) Limited")).toBe(
      "Dixon Technologies",
    );
    expect(googleNewsUrl("Larsen & Toubro Limited")).toBe(
      "https://news.google.com/rss/search?q=%22Larsen%20%26%20Toubro%22%20stock%20OR%20shares&hl=en-IN&gl=IN&ceid=IN:en",
    );
  });
});
