import type { Stance } from "@/lib/agents/schemas";
import art from "./art.json";

/** What `pnpm art` made: size of the largest file, and the widths there are. */
export type Artwork = { width: number; height: number; widths: number[] };
export type SculptureName = keyof typeof art;

export const ARTWORKS: Record<SculptureName, Artwork> = art;

/** The statue that goes with a verdict. */
export const STATUES: Record<Stance, SculptureName> = {
  Favourable: "bull",
  Neutral: "judge",
  Cautious: "bear",
};
