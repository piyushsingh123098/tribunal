import { ARTWORKS, type SculptureName } from "@/lib/view/art";
import { Lens } from "./lens";

/** A treated sculpture photo from `pnpm art`. */
export function Sculpture({
  name,
  alt = "",
  sizes,
  eager = false,
  className,
}: {
  name: SculptureName;
  alt?: string;
  sizes: string;
  eager?: boolean;
  className?: string;
}) {
  const { width, height, widths } = ARTWORKS[name];
  const set = (type: string) =>
    widths.map((w) => `/art/${name}-${w}.${type} ${w}w`).join(", ");
  return (
    <picture>
      <source type="image/avif" srcSet={set("avif")} sizes={sizes} />
      {/* The files are already sized and compressed, so next/image adds nothing. */}
      <img
        src={`/art/${name}-${widths[0]}.webp`}
        srcSet={set("webp")}
        sizes={sizes}
        width={width}
        height={height}
        alt={alt}
        loading={eager ? "eager" : "lazy"}
        fetchPriority={eager ? "high" : undefined}
        className={className}
      />
    </picture>
  );
}

/** The sculpture as halftone dots, with the photo showing through around the pointer. */
export function LensSculpture({
  name,
  sizes,
  lazy = false,
  className,
}: {
  name: SculptureName;
  sizes: string;
  /** For statues below the first screen. */
  lazy?: boolean;
  className?: string;
}) {
  return (
    <Lens className={className}>
      <Sculpture
        name={name}
        sizes={sizes}
        eager={!lazy}
        className="h-auto w-full lens-dots"
      />
      <Sculpture
        name={name}
        sizes={sizes}
        eager={!lazy}
        className="absolute inset-0 h-auto w-full lens-photo"
      />
    </Lens>
  );
}
