import type { SculptureName } from "@/lib/view/art";
import { Sculpture } from "./sculpture";

const WIDTH: Record<SculptureName, string> = {
  bull: "w-56 md:w-120",
  bear: "w-40 md:w-80",
  judge: "w-40 md:w-80",
};

/** A page with one thing to say: nothing here, nothing yet, or something broke. */
export function Notice({
  header,
  title,
  statue,
  children,
}: {
  header: React.ReactNode;
  title: React.ReactNode;
  statue: SculptureName;
  children: React.ReactNode;
}) {
  return (
    <div
      data-ground="dark"
      className="-mb-28 min-h-screen bg-linear-to-b from-ink via-navy to-ink pb-28 text-fg"
    >
      {header}
      <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 pt-16 md:grid-cols-[1fr_auto] md:px-8 md:pt-20">
        <div>
          <h1 className="max-w-3xl text-head tight md:text-display">{title}</h1>
          <div className="mt-6 max-w-md text-lead">{children}</div>
        </div>
        <Sculpture
          name={statue}
          sizes="(min-width: 768px) 480px, 224px"
          eager
          className={`h-auto ${WIDTH[statue]}`}
        />
      </div>
    </div>
  );
}
