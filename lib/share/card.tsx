import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import type { Stance } from "@/lib/agents/schemas";
import { STATUES, type SculptureName } from "@/lib/view/art";
import { shareFonts } from "./fonts";

export const SHARE_SIZE = { width: 1200, height: 630 };

/** As in globals.css, which can't be read here. */
const C = {
  fg: "#f4f6fb",
  quiet: "#bccbea",
  ink: "#070b17",
  bull: "#d4f33a",
  bear: "#e27f76",
  judge: "#c9a45c",
};
const SERIF = { fontFamily: "Instrument Serif", letterSpacing: "0" };

// Written out, so that the build packs these files with the page.
const FILES: Record<SculptureName, () => Promise<Buffer>> = {
  bull: () => readFile(join(process.cwd(), "assets/share/bull.png")),
  bear: () => readFile(join(process.cwd(), "assets/share/bear.png")),
  judge: () => readFile(join(process.cwd(), "assets/share/judge.png")),
};
/** Height on the card, and how far from its right edge. */
const PLACE: Record<SculptureName, { height: number; right: number }> = {
  bull: { height: 400, right: 16 },
  bear: { height: 500, right: 90 },
  judge: { height: 500, right: 60 },
};

export type ShareVerdict = {
  stance: Stance;
  borderline: boolean;
  bull: number;
  bear: number;
};

/** A court stamp, as StanceSeal draws it but without the words round the rim. */
function Seal({ stance, borderline }: ShareVerdict) {
  const ring = (inset: number, width: number, style: "solid" | "dashed") => (
    <div
      style={{
        position: "absolute",
        top: inset,
        right: inset,
        bottom: inset,
        left: inset,
        borderRadius: 999,
        border: `${width}px ${style} ${C.judge}`,
      }}
    />
  );
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        position: "absolute",
        right: 370,
        top: 330,
        width: 230,
        height: 230,
        borderRadius: 999,
        background: C.ink,
        color: C.judge,
        transform: "rotate(-6deg)",
      }}
    >
      {ring(0, 5, borderline ? "dashed" : "solid")}
      {ring(16, 2, "solid")}
      <div style={{ ...SERIF, fontSize: 48, lineHeight: 1 }}>{stance}</div>
      {borderline && (
        <div style={{ ...SERIF, fontSize: 26, marginTop: 4 }}>borderline</div>
      )}
    </div>
  );
}

function Weights({ bull, bear }: ShareVerdict) {
  const side = (weight: number, background: string) => (
    <div
      style={{ flexGrow: weight, flexBasis: 0, background, borderRadius: 999 }}
    />
  );
  return (
    <div style={{ display: "flex", flexDirection: "column", width: 480 }}>
      <div
        style={{
          display: "flex",
          gap: 4,
          height: 20,
          padding: 4,
          borderRadius: 999,
          background: C.ink,
        }}
      >
        {bull > 0 && side(bull, C.bull)}
        {bear > 0 && side(bear, C.bear)}
      </div>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          marginTop: 12,
          fontSize: 26,
        }}
      >
        <div>{`Bull ${bull}`}</div>
        <div>{`Bear ${bear}`}</div>
      </div>
    </div>
  );
}

/** The picture a link to a page shows when it is shared. */
export async function shareCard({
  title,
  serif,
  line,
  verdict,
  statue = verdict ? STATUES[verdict.stance] : "judge",
}: {
  title: string;
  /** The end of the title, in the court's serif. */
  serif?: string;
  line: string;
  verdict?: ShareVerdict;
  statue?: SculptureName;
}): Promise<ImageResponse> {
  const [fonts, art] = await Promise.all([shareFonts(), FILES[statue]()]);
  const { height, right } = PLACE[statue];
  return new ImageResponse(
    <div
      style={{
        display: "flex",
        position: "relative",
        width: "100%",
        height: "100%",
        color: C.fg,
        fontFamily: "Hanken Grotesk",
        letterSpacing: "-0.03em",
        background:
          "linear-gradient(to bottom, #070b17, #0b1f4d 40%, #1546b0 110%)",
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
      <img
        src={`data:image/png;base64,${art.toString("base64")}`}
        height={height}
        style={{ position: "absolute", right, bottom: 56 }}
      />
      {verdict && <Seal {...verdict} />}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          width: 760,
          padding: "52px 0 0 64px",
        }}
      >
        <div style={{ fontSize: 34 }}>Tribunal</div>
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            columnGap: 20,
            marginTop: 56,
            fontSize: title.length > 24 ? 64 : 84,
            lineHeight: 1.05,
          }}
        >
          <div>{title}</div>
          {serif && <div style={SERIF}>{serif}</div>}
        </div>
        <div
          style={{
            marginTop: 22,
            width: verdict ? 480 : 600,
            fontSize: 28,
            letterSpacing: "-0.01em",
            lineHeight: 1.35,
            color: C.quiet,
          }}
        >
          {line}
        </div>
        {verdict && (
          <div style={{ display: "flex", marginTop: 36 }}>
            <Weights {...verdict} />
          </div>
        )}
      </div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          position: "absolute",
          left: 0,
          right: 0,
          bottom: 0,
          height: 56,
          padding: "0 64px",
          background: C.ink,
          color: C.quiet,
          fontSize: 22,
          letterSpacing: "0",
        }}
      >
        Educational research tool, not investment advice.
      </div>
    </div>,
    { ...SHARE_SIZE, fonts },
  );
}
