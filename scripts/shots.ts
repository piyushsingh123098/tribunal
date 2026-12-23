/**
 * Full-page screenshots of a running site at phone and desktop width.
 *
 *   pnpm shots design [--base http://localhost:3000] [--out .shots]
 *
 * Uses the Chrome already on this computer. Also fails on a page that scrolls
 * sideways or logs an error.
 */
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { chromium, type Browser } from "@playwright/test";

const { values: args, positionals } = parseArgs({
  args: process.argv.slice(2).filter((a) => a !== "--"),
  allowPositionals: true,
  options: {
    base: { type: "string", default: "http://localhost:3000" },
    out: { type: "string", default: ".shots" },
  },
});
const WIDTHS = [390, 1440];

async function shoot(browser: Browser, path: string, width: number) {
  const page = await browser.newPage({
    viewport: { width, height: width < 768 ? 844 : 900 },
    reducedMotion: "reduce",
  });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto(`${args.base}/${path}`, { timeout: 30_000 });
  await page.waitForLoadState("networkidle", { timeout: 30_000 });
  const extra = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  const name = `${path.replace(/\W+/g, "-") || "home"}-${width}.png`;
  // One screen as tall as the page, so fixed layers cover it as they should.
  const tall = await page.evaluate(() => document.documentElement.scrollHeight);
  await page.setViewportSize({ width, height: tall });
  await page.waitForTimeout(500);
  await page.screenshot({ path: join(args.out, name) });
  console.log(
    `${name}: ${extra > 0 ? `SCROLLS SIDEWAYS by ${extra}px` : "fits"}${errors.length ? `, errors: ${errors.join(" | ")}` : ""}`,
  );
  if (extra > 0 || errors.length) process.exitCode = 1;
  await page.close();
}

async function main() {
  mkdirSync(args.out, { recursive: true });
  const paths = (positionals.length ? positionals : [""]).map((p) =>
    p.replace(/^\/|\/$/g, ""),
  );
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    for (const path of paths)
      await Promise.all(WIDTHS.map((w) => shoot(browser, path, w)));
  } finally {
    await browser.close();
  }
}

main().catch((e: unknown) => {
  console.error(e);
  process.exitCode = 1;
});
