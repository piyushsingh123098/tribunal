import { SHARE_SIZE, shareCard } from "@/lib/share/card";
import { day, shortName } from "@/lib/view/format";
import { loadStock } from "@/lib/view/load";

export const alt = "The Tribunal's verdict on this stock, with its weights";
export const size = SHARE_SIZE;
export const contentType = "image/png";

export default async function Image({
  params,
}: {
  params: Promise<{ symbol: string }>;
}) {
  const page = await loadStock((await params).symbol);
  if (page.kind === "report") {
    const { name, symbol, asOf, verdict } = page.report;
    return shareCard({
      title: shortName(name),
      line: verdict.kept_stance
        ? `NSE: ${symbol} · previous stance kept, the new run leaned ${verdict.kept_stance.lean}`
        : `NSE: ${symbol} · data from ${day(asOf)}`,
      verdict: {
        stance: verdict.stance,
        borderline: verdict.borderline ?? false,
        ...verdict.scores,
      },
    });
  }
  if (page.kind === "data")
    return shareCard({
      title: shortName(page.pack.name),
      line: `NSE: ${page.pack.symbol} · awaiting trial. A Bull, a Bear and a Judge will argue over its data.`,
    });
  return shareCard({
    title: "Every stock gets",
    serif: "a trial.",
    line: "A Bull, a Bear and a Judge argue over Indian stocks, with every claim tied to its evidence.",
  });
}
