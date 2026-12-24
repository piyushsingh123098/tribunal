import "server-only";
import { cacheLife } from "next/cache";

/** Everything a card may say: printable ASCII and a few marks. */
const LETTERS =
  Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join("") +
  "·₹–’é";
const FONTS = [
  { name: "Hanken Grotesk", weight: 500 },
  { name: "Instrument Serif", weight: 400 },
] as const;

/**
 * The site's fonts as TrueType, which share images need: next/font only makes
 * WOFF2. Google serves TrueType to anything that isn't a browser.
 */
async function loadFont(name: string, weight: number) {
  "use cache";
  try {
    const query = new URLSearchParams({
      family: `${name}:wght@${weight}`,
      text: LETTERS,
    });
    const get = async (url: string) => {
      const res = await fetch(url, { signal: AbortSignal.timeout(5_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res;
    };
    const css = await (
      await get(`https://fonts.googleapis.com/css2?${query}`)
    ).text();
    const url = /src: url\((https:[^)]+)\) format\('truetype'\)/.exec(css)?.[1];
    if (!url) throw new Error("no TrueType file offered");
    const data = await (await get(url)).arrayBuffer();
    cacheLife("max");
    return data;
  } catch (e) {
    console.error(`share image font ${name}:`, e);
    cacheLife("minutes");
    return null;
  }
}

/** Fonts for a card. Without them it falls back to the renderer's own. */
export async function shareFonts() {
  const fonts = await Promise.all(
    FONTS.map(async ({ name, weight }) => {
      const data = await loadFont(name, weight);
      return data ? [{ name, weight, data, style: "normal" as const }] : [];
    }),
  );
  return fonts.flat();
}
