import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Tribunal: every stock gets a trial",
    short_name: "Tribunal",
    description:
      "A Bull and a Bear argue over an Indian stock, and a Judge decides. Educational research tool, not investment advice.",
    start_url: "/",
    display: "browser",
    background_color: "#070b17",
    theme_color: "#070b17",
    icons: [192, 512].map((size) => ({
      src: `/icon-${size}.png`,
      sizes: `${size}x${size}`,
      type: "image/png",
      purpose: "maskable",
    })),
  };
}
