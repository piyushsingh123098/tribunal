/**
 * Give every sculpture photo the same treatment, so they read as one set: cut
 * out from its backdrop, greyscale, slight cool tint towards navy, more
 * contrast, light grain.
 *
 *   pnpm art                        public/art/raw/* -> public/art/
 *   pnpm art --only bull            one photo, leaving the others' files alone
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
import { REPAIRS, type Repair } from "./art-repairs";

const DEFAULT_OUT = "public/art";
const MANIFEST = "lib/view/art.json";
const { values: args } = parseArgs({
  args: process.argv.slice(2).filter((a) => a !== "--"),
  options: {
    in: { type: "string", default: "public/art/raw" },
    out: { type: "string", default: DEFAULT_OUT },
    only: { type: "string" },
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

/** A smooth closed curve through the points, as an SVG path. */
function curve(points: Repair["feet"][number]) {
  const at = (i: number) => points[(i + points.length) % points.length]!;
  const steps = points.map(([x, y], i) => {
    const [before, next, after] = [at(i - 1), at(i + 1), at(i + 2)];
    const a = [x + (next[0] - before[0]) / 6, y + (next[1] - before[1]) / 6];
    const b = [next[0] - (after[0] - x) / 6, next[1] - (after[1] - y) / 6];
    return `C${a} ${b} ${next}`;
  });
  return `M${at(0)} ${steps.join(" ")}Z`;
}

/** White where the shapes are, one channel, the size of the photo. */
const drawn = (shapes: string, [width, height]: Repair["size"], blur: number) =>
  sharp(
    Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%"/><g fill="#fff">${shapes}</g></svg>`,
    ),
  )
    .blur(blur)
    .extractChannel("red")
    .raw()
    .toBuffer();

/** Draw the hidden foot into the photo, fading into what can be seen of the leg. */
async function restoreFoot(photo: Buffer, { size, copy }: Repair) {
  if (!copy) return photo;
  const { left, top, width, height, by, below } = copy;
  const to = { left: left + by[0], top: top + by[1] };
  const edge = below.map((p) => p.join()).join(" ");
  const shown = await drawn(
    `<polygon points="${edge} ${size[0]},${size[1]} 0,${size[1]}"/>`,
    size,
    2.5,
  );
  const alpha = await sharp(shown, {
    raw: { width: size[0], height: size[1], channels: 1 },
  })
    .extract({ ...to, width, height })
    .toColourspace("b-w")
    .raw()
    .toBuffer();
  const foot = await sharp(photo)
    .extract({ left, top, width, height })
    .joinChannel(alpha, { raw: { width, height, channels: 1 } })
    .png()
    .toBuffer();
  return sharp(photo)
    .composite([{ input: foot, ...to }])
    .removeAlpha()
    .png()
    .toBuffer();
}

/** Mean colour of the chosen pixels within `r` of each pixel; null where there are none. */
function meansAround(
  photo: Buffer,
  chosen: (i: number) => boolean,
  width: number,
  r: number,
) {
  const height = photo.length / 3 / width;
  // Running sums over all pixels above and to the left: red, green, blue, count.
  const row = (width + 1) * 4;
  const sums = new Float64Array(row * (height + 1));
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const at = (y + 1) * row + (x + 1) * 4;
      const use = chosen(i) ? 1 : 0;
      for (let c = 0; c < 4; c++)
        sums[at + c] =
          (c < 3 ? photo[i * 3 + c]! : 1) * use +
          sums[at + c - 4]! +
          sums[at + c - row]! -
          sums[at + c - row - 4]!;
    }
  return (i: number) => {
    const [x, y] = [i % width, Math.floor(i / width)];
    const [x0, x1] = [Math.max(0, x - r), Math.min(width, x + r + 1)];
    const [y0, y1] = [Math.max(0, y - r), Math.min(height, y + r + 1)];
    const sum = [0, 1, 2, 3].map(
      (c) =>
        sums[y1 * row + x1 * 4 + c]! -
        sums[y0 * row + x1 * 4 + c]! -
        sums[y1 * row + x0 * 4 + c]! +
        sums[y0 * row + x0 * 4 + c]!,
    );
    return sum[3]! < 1 ? null : sum.slice(0, 3).map((v) => v / sum[3]!);
  };
}

/** Pixels on either side of the found edge that may be part backdrop. */
const EDGE_IN = 5;
const EDGE_OUT = 3;
/** Below this colour distance the found edge stands; from twice it, the colours decide. */
const DISTINCT = 40;

/**
 * Work out how much of each edge pixel is backdrop from the colours on both
 * sides, and take that part out of its colour, so no pale rim is left.
 */
function refineEdge(photo: Buffer, mask: Buffer, width: number, floor: number) {
  const hard = Buffer.from(mask.map((v) => (v > 127 ? 255 : 0)));
  const core = spreadTone(hard, width, EDGE_IN, Math.min);
  const reach = spreadTone(hard, width, EDGE_OUT, Math.max);
  const end = floor * width;
  const inside = meansAround(photo, (i) => core[i]! > 0, width, 14);
  const outside = meansAround(photo, (i) => !reach[i] && i < end, width, 14);
  const colours = Buffer.from(photo);
  const alpha = Buffer.from(mask);
  for (let i = 0; i < end; i++) {
    if (core[i]) alpha[i] = 255;
    if (core[i] || !reach[i]) continue;
    const [front, back] = [inside(i), outside(i)];
    if (!front || !back) continue;
    const apart = front.map((v, c) => v - back[c]!);
    const distance = Math.hypot(...apart);
    const trust = Math.min(1, distance / DISTINCT - 1);
    if (trust <= 0) continue;
    const along = apart.reduce(
      (sum, d, c) => sum + d * (photo[i * 3 + c]! - back[c]!),
      0,
    );
    const share = Math.min(1, Math.max(0, along / distance ** 2));
    const shown = Math.min(1, Math.max(0, (share - 0.15) / 0.5));
    alpha[i] = Math.round(shown * 255 * trust + mask[i]! * (1 - trust));
    for (let c = 0; c < 3; c++) {
      const own = photo[i * 3 + c]!;
      const pure =
        share < 0.35 ? front[c]! : (own - (1 - share) * back[c]!) / share;
      colours[i * 3 + c] = Math.min(
        255,
        Math.max(0, pure * trust + own * (1 - trust)),
      );
    }
  }
  return { colours, alpha };
}

/** Apply a photo's repair to it and to the mask that the search found. */
async function mend(photo: Buffer, found: Buffer, repair: Repair) {
  const { size, floor } = repair;
  const [width, height] = size;
  const polygons = (all: Repair["solid"]) =>
    drawn(
      all.map((p) => `<polygon points="${p.join(" ")}"/>`).join(""),
      size,
      0.6,
    );
  const [solid, gaps] = await Promise.all([
    polygons(repair.solid),
    polygons(repair.gaps),
  ]);
  const settle = (mask: Buffer) =>
    Buffer.from(
      mask.map((v, i) => Math.min(Math.max(v, solid[i]!), 255 - gaps[i]!)),
    );
  const restored = await sharp(await restoreFoot(photo, repair))
    .raw()
    .toBuffer();
  const refined = refineEdge(restored, settle(found), width, floor);
  const alpha = settle(refined.alpha);
  // The search had no say there, so neither has its colour.
  for (let i = 0; i < solid.length; i++)
    if (solid[i]! > 127)
      restored.copy(refined.colours, i * 3, i * 3, i * 3 + 3);
  // From the floor down, the outlines decide.
  const shapes = repair.feet.map((f) => `<path d="${curve(f)}"/>`).join("");
  const outlined = await drawn(shapes, size, 0.7);
  outlined.copy(alpha, floor * width, floor * width);
  const image = await sharp(refined.colours, {
    raw: { width, height, channels: 3 },
  })
    .png()
    .toBuffer();
  return { image, mask: alpha };
}

/** The photo with a transparent backdrop, trimmed to the sculpture. */
async function cutOut(file: string) {
  const repair = REPAIRS[parse(file).name];
  const meta = await sharp(file).metadata();
  const upright = sharp(file).rotate();
  if (meta.hasAlpha) return upright.trim().png().toBuffer();
  const { data, info } = await upright
    .removeAlpha()
    .toBuffer({ resolveWithObject: true });
  if (repair && repair.size.join() !== [info.width, info.height].join())
    throw new Error(`${file}: its outlines were drawn on another photo`);
  // Enlarged evenly, so rounding can leave it a row or column short.
  const large = await sharp(await findSubject(file))
    .resize(info.width, info.height, { fit: "inside" })
    .png()
    .toBuffer({ resolveWithObject: true });
  const found = await sharp(large.data)
    .extend({
      right: info.width - large.info.width,
      bottom: info.height - large.info.height,
      extendWith: "copy",
    })
    .toColourspace("b-w")
    .raw()
    .toBuffer();
  const { image, mask } = repair
    ? await mend(data, found, repair)
    : { image: data, mask: found };
  const cut = await sharp(image)
    .joinChannel(mask, {
      raw: { width: info.width, height: info.height, channels: 1 },
    })
    .png()
    .toBuffer();
  return sharp(cut)
    .trim()
    .flop(repair?.mirror ?? false)
    .png()
    .toBuffer();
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

async function treat(cut: Buffer, wanted: number, soft = false) {
  const { data: sized, info } = await sharp(cut)
    .resize(wanted, undefined, { fit: "inside", withoutEnlargement: true })
    .png()
    .toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  const alpha = await sharp(sized).extractChannel("alpha").raw().toBuffer();
  const grey = await sharp(sized)
    .flatten({ background: "#777777" })
    .greyscale()
    .normalise(soft ? { lower: 1, upper: 99.5 } : { lower: 2, upper: 98 })
    .linear(soft ? 0.84 : 1.05, soft ? 26 : 4)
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
  const files = readdirSync(args.in).filter(
    (f) =>
      /\.(?:jpe?g|png|tiff?|webp)$/i.test(f) &&
      (!args.only || parse(f).name === args.only),
  );
  if (!files.length) return console.log(`No images in ${args.in}.`);
  mkdirSync(args.out, { recursive: true });
  const credits = readFileSync(join(DEFAULT_OUT, "CREDITS.md"), "utf8");
  const manifest: Record<
    string,
    { width: number; height: number; widths: number[] }
  > = args.only ? JSON.parse(readFileSync(MANIFEST, "utf8")) : {};

  for (const file of files) {
    const { name } = parse(file);
    if (!credits.includes(file))
      console.warn(`${file}: add its source to ${DEFAULT_OUT}/CREDITS.md`);
    const cut = await cutOut(join(args.in, file));
    const widths: number[] = [];
    let size = { width: 0, height: 0 };
    for (const wanted of WIDTHS) {
      const { image, width, height } = await treat(
        cut,
        wanted,
        REPAIRS[name]?.soft,
      );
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
    writeFileSync(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`);
}

main().catch((e: unknown) => {
  console.error(e);
  process.exitCode = 1;
});
