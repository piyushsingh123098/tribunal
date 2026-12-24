import { SHARE_SIZE, shareCard } from "@/lib/share/card";

export const alt = "How Tribunal checks every claim";
export const size = SHARE_SIZE;
export const contentType = "image/png";

export default function Image() {
  return shareCard({
    title: "Two sides argue. One judge decides.",
    serif: "Code checks all three.",
    line: "How public data becomes a debate and a verdict, and every check on the way.",
  });
}
