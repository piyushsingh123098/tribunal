import type { Condition, Evidence } from "@/lib/view/report";
import { Badge } from "./badge";
import { CitedText } from "./cited";

/** What would change the view, by direction. */
export function ConditionList({
  conditions,
  evidence,
}: {
  conditions: Condition[];
  evidence: Evidence;
}) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {(["Favourable", "Cautious"] as const).map((towards) => {
        const list = conditions.filter((c) => c.towards === towards);
        return (
          <section key={towards} className="rise card">
            <h3 className="text-small text-quiet">
              Towards
              <span className="block font-display text-head text-fg">
                {towards}
              </span>
            </h3>
            <ul className="mt-6">
              {list.map((c) => (
                <li
                  key={c.condition}
                  className="border-t border-rule py-4 text-body/8"
                >
                  <CitedText text={c.condition} evidence={evidence} />
                  {c.flag && (
                    <p>
                      <Badge strong>{c.flag}</Badge>
                    </p>
                  )}
                </li>
              ))}
              {!list.length && (
                <li className="border-t border-rule py-4 text-small text-quiet">
                  The Judge gave no usable condition in this direction.
                </li>
              )}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
