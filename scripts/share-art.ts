/**
 * The sculptures as PNG for the share images, which can't read AVIF or WebP.
 * Made from the files `pnpm art` wrote, so run it after that.
 *
 *   pnpm art:share
 */
import { mkdirSync } from "node:fs";
import sharp from "sharp";
import { ARTWORKS } from "@/lib/view/art";

const OUT = "assets/share";
const HEIGHT = 560;

async function main() {
  mkdirSync(OUT, { recursive: true });
  for (const [name, { widths }] of Object.entries(ARTWORKS)) {
    const { width, height, size } = await sharp(
      `public/art/${name}-${widths.at(-1)}.webp`,
    )
      .resize({ height: HEIGHT, withoutEnlargement: true })
      .png({ palette: true, quality: 90 })
      .toFile(`${OUT}/${name}.png`);
    console.log(
      `${name}.png ${width}x${height}, ${Math.round(size / 1024)} KB`,
    );
  }
}

main().catch((e: unknown) => {
  console.error(e);
  process.exitCode = 1;
});
