/**
 * Give every sculpture photo the same treatment, so they read as one set: cut
 * out from its backdrop, greyscale, slight cool tint towards navy, more
 * contrast, light grain.
 *
 *   pnpm art                        public/art/raw/* -> public/art/
 *   pnpm art --in dir --out dir     anywhere else
 *
 * Writes <name>-<width> as AVIF and WebP at two widths, and the sizes the
 * pages need to lib/view/art.json.
 */
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { join, parse } from "node:path";
import { parseArgs } from "node:util";
import sharp from "sharp";

const DEFAULT_OUT = "public/art";
const { values: args } = parseArgs({
  args: process.argv.slice(2).filter((a) => a !== "--"),
  options: {
    in: { type: "string", default: "public/art/raw" },
    out: { type: "string", default: DEFAULT_OUT },
  },
});

const WIDTHS = [700, 1400];
/** What the greys lean towards: navy, lightened. */
const COOL = { r: 188, g: 196, b: 214 };
/** The backdrop is found on a copy this wide. */
const MASK_WIDTH = 1000;
/** Most a backdrop pixel may differ from its neighbour (0 to 255). */
const SMOOTH = 2;
/** Backdrops are neutral grey; marble and bronze are warmer (red minus blue). */
const WARM = 9;
/** How near a walled-off patch must be to the backdrop beside it to be a gap. */
const GAP = 14;
/** Pixels a hole needs to count as a gap. */
const MIN_GAP = 1_500;

/** Threads up to twice this many pixels wide don't hold a piece on. */
const THREAD = 5;

/** Each pixel becomes the darkest (or lightest) within `r` of it. */
function spreadTone(
  mask: Buffer,
  width: number,
  r: number,
  pick: typeof Math.min,
) {
  const pass = (
    from: Buffer,
    step: number,
    at: (i: number) => number,
    size: number,
  ) =>
    from.map((_, i) => {
      let tone = from[i]!;
      for (let d = -r; d <= r; d++)
        if (at(i) + d >= 0 && at(i) + d < size)
          tone = pick(tone, from[i + d * step]!);
      return tone;
    }) as Buffer;
  const rows = pass(mask, 1, (i) => i % width, width);
  const height = mask.length / width;
  return pass(rows, width, (i) => Math.floor(i / width), height);
}

/** Drop scraps, such as a cast shadow, that hang on by a thread. */
function dropScraps(mask: Buffer, width: number) {
  const core = spreadTone(mask, width, THREAD, Math.min);
  tidy(core, width);
  const kept = spreadTone(core, width, THREAD + 2, Math.max);
  for (let i = 0; i < mask.length; i++) if (!kept[i]) mask[i] = 0;
}

/** Keep the largest piece only, and refill holes too small to be real gaps. */
function tidy(mask: Buffer, width: number) {
  const seen = new Uint8Array(mask.length);
  const pieces: { value: number; pixels: number[] }[] = [];
  for (let start = 0; start < mask.length; start++) {
    if (seen[start]) continue;
    const value = mask[start]!;
    const pixels = [start];
    seen[start] = 1;
    for (let k = 0; k < pixels.length; k++) {
      const i = pixels[k]!;
      const x = i % width;
      for (const n of [
        x > 0 ? i - 1 : -1,
        x < width - 1 ? i + 1 : -1,
        i - width,
        i + width,
      ])
        if (n >= 0 && n < mask.length && !seen[n] && mask[n] === value) {
          seen[n] = 1;
          pixels.push(n);
        }
    }
    pieces.push({ value, pixels });
  }
  const main = pieces
    .filter((p) => p.value === 255)
    .reduce((x, y) => (y.pixels.length > x.pixels.length ? y : x));
  for (const p of pieces) {
    if (p.value === 255 && p !== main) for (const i of p.pixels) mask[i] = 0;
    if (p.value === 0 && p.pixels.length < MIN_GAP)
      for (const i of p.pixels) mask[i] = 255;
  }
}

/**
 * Where the sculpture is: 255, and 0 on the backdrop. Studio backdrops are
 * smooth and grey, so everything reachable from the edge without a jump or a
 * warm tone is backdrop. Gaps it can't reach, such as between legs, are found by
 * matching the backdrop on the same row.
 */
async function findSubject(file: string) {
  const { data, info } = await sharp(file)
    .rotate()
    .removeAlpha()
    .toColourspace("srgb")
    .resize(MASK_WIDTH)
    .blur(1.5)
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width, height, channels } = info;
  const mask = Buffer.alloc(width * height, 255);
  const queue: number[] = [];
  const visit = (i: number) => {
    if (mask[i] === 0) return;
    mask[i] = 0;
    queue.push(i);
  };
  for (let x = 0; x < width; x++) {
    visit(x);
    visit((height - 1) * width + x);
  }
  for (let y = 0; y < height; y++) {
    visit(y * width);
    visit(y * width + width - 1);
  }
  const jump = (a: number, b: number) => {
    let most = 0;
    for (let c = 0; c < channels; c++)
      most = Math.max(
        most,
        Math.abs(data[a * channels + c]! - data[b * channels + c]!),
      );
    return most;
  };
  const tone = (i: number) => data[i * channels + 1]!;
  const isWarm = (i: number) =>
    data[i * channels]! - data[i * channels + 2]! > WARM;
  const spread = () => {
    for (let next = queue.pop(); next !== undefined; next = queue.pop()) {
      const x = next % width;
      const near = [
        x > 0 ? next - 1 : -1,
        x < width - 1 ? next + 1 : -1,
        next - width,
        next + width,
      ];
      for (const n of near)
        if (n >= 0 && n < mask.length && !isWarm(n) && jump(next, n) <= SMOOTH)
          visit(n);
    }
  };
  spread();
  for (let y = 0; y < height; y++) {
    const row = Array.from({ length: width }, (_, x) => y * width + x);
    const backdrop = row.filter((i) => mask[i] === 0);
    if (backdrop.length < width / 10) continue;
    const mean =
      backdrop.reduce((sum, i) => sum + tone(i), 0) / backdrop.length;
    // Dark backdrops are too close to shadows on the sculpture to tell apart.
    if (mean < 90) continue;
    for (const i of row)
      if (mask[i] && !isWarm(i) && Math.abs(tone(i) - mean) < GAP) visit(i);
  }
  spread();
  dropScraps(mask, width);
  tidy(mask, width);
  // Pull the edge in by a pixel or two, so no backdrop rims the sculpture.
  return sharp(mask, { raw: { width, height, channels: 1 } })
    .median(5)
    .blur(1.8)
    .linear(2, -230)
    .png()
    .toBuffer();
}

/** The photo with a transparent backdrop, trimmed to the sculpture. */
async function cutOut(file: string) {
  const meta = await sharp(file).metadata();
  const upright = sharp(file).rotate();
  if (meta.hasAlpha) return upright.trim().png().toBuffer();
  const { data, info } = await upright
    .removeAlpha()
    .toBuffer({ resolveWithObject: true });
  const mask = await sharp(await findSubject(file))
    .resize(info.width, info.height, { fit: "fill" })
    .toColourspace("b-w")
    .raw()
    .toBuffer();
  const cut = await sharp(data)
    .joinChannel(mask, {
      raw: { width: info.width, height: info.height, channels: 1 },
    })
    .png()
    .toBuffer();
  return sharp(cut).trim().png().toBuffer();
}

/** A tile of film grain that changes tones by a few percent. */
const grain = (width: number, height: number) =>
  sharp({
    create: {
      width,
      height,
      channels: 3,
      background: "#808080",
      noise: { type: "gaussian", mean: 128, sigma: 12 },
    },
  })
    .png()
    .toBuffer();

async function treat(cut: Buffer, wanted: number) {
  const { data: sized, info } = await sharp(cut)
    .resize(wanted, undefined, { withoutEnlargement: true })
    .png()
    .toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  const alpha = await sharp(sized).extractChannel("alpha").raw().toBuffer();
  const grey = await sharp(sized)
    .flatten({ background: "#777777" })
    .greyscale()
    .normalise({ lower: 2, upper: 98 })
    .linear(1.05, 4)
    .toColourspace("srgb")
    .png()
    .toBuffer();
  const grained = await sharp(grey)
    .composite([{ input: await grain(width, height), blend: "soft-light" }])
    .removeAlpha()
    .png()
    .toBuffer();
  // Tint last: sharp applies it before compositing in a single pipeline.
  const tinted = await sharp(grained).tint(COOL).removeAlpha().png().toBuffer();
  const image = await sharp(tinted)
    .joinChannel(alpha, { raw: { width, height, channels: 1 } })
    .png()
    .toBuffer();
  return { image, width, height };
}

async function main() {
  if (!existsSync(args.in)) {
    console.log(`No ${args.in} folder yet: add the source photos there first.`);
    return;
  }
  const files = readdirSync(args.in).filter((f) =>
    /\.(?:jpe?g|png|tiff?|webp)$/i.test(f),
  );
  if (!files.length) return console.log(`No images in ${args.in}.`);
  mkdirSync(args.out, { recursive: true });
  const credits = readFileSync(join(DEFAULT_OUT, "CREDITS.md"), "utf8");
  const manifest: Record<
    string,
    { width: number; height: number; widths: number[] }
  > = {};

  for (const file of files) {
    const { name } = parse(file);
    if (!credits.includes(file))
      console.warn(`${file}: add its source to ${DEFAULT_OUT}/CREDITS.md`);
    const cut = await cutOut(join(args.in, file));
    const widths: number[] = [];
    let size = { width: 0, height: 0 };
    for (const wanted of WIDTHS) {
      const { image, width, height } = await treat(cut, wanted);
      if (widths.includes(width)) continue;
      if (width < wanted)
        console.warn(`${file}: the sculpture is only ${width}px wide`);
      const out = join(args.out, `${name}-${width}`);
      await Promise.all([
        sharp(image).avif({ quality: 58 }).toFile(`${out}.avif`),
        sharp(image).webp({ quality: 80 }).toFile(`${out}.webp`),
      ]);
      widths.push(width);
      size = { width, height };
    }
    manifest[name] = { ...size, widths };
    console.log(`${file} -> ${name}-{${widths.join(",")}}.{avif,webp}`);
  }
  if (args.out === DEFAULT_OUT)
    writeFileSync(
      "lib/view/art.json",
      `${JSON.stringify(manifest, null, 2)}\n`,
    );
}

main().catch((e: unknown) => {
  console.error(e);
  process.exitCode = 1;
});
