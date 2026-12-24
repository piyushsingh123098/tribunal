import { SHARE_SIZE, shareCard } from "@/lib/share/card";

export const alt = "Tribunal: every stock gets a trial";
export const size = SHARE_SIZE;
export const contentType = "image/png";

export default function Image() {
  return shareCard({
    title: "Every stock gets",
    serif: "a trial.",
    line: "A Bull argues for it, a Bear argues against it, and a Judge decides. You can check every word against the evidence.",
    statue: "bull",
  });
}
