/** Plain-text rendering of a tribunal report for the terminal and eval files. */
import { STANCES, type Rebuttal, type Verdict } from "@/lib/agents/schemas";
import type { SideCase, TribunalReport } from "@/lib/agents/tribunal";
import { noteId } from "@/lib/data/pack";

const WIDTH = 92;

/** Word-wrap with a first-line prefix and a hanging indent. */
function wrap(text: string, first = "", rest = " ".repeat(first.length)) {
  const lines: string[] = [];
  let line = first;
  let empty = true;
  for (const word of text.split(/\s+/)) {
    if (!empty && line.length + word.length + 1 > WIDTH) {
      lines.push(line);
      line = rest;
      empty = true;
    }
    line += (empty ? "" : " ") + word;
    empty = false;
  }
  return [...lines, line].join("\n");
}

const flag = (unverified?: true) => (unverified ? "  (!) unverified" : "");
const heading = (s: string) => `\n${s}\n${"-".repeat(s.length)}`;

export const totalTokens = (r: TribunalReport) =>
  r.usage.reduce((sum, u) => sum + u.input + u.output, 0);

function sideLines(name: string, c: SideCase, opponent: string): string[] {
  const lines = [heading(name)];
  if (!c.opening) return [...lines, "(no opening: the agent failed)"];
  const o = c.opening;
  lines.push(
    wrap(o.thesis, "Thesis: ", "  "),
    `Confidence: ${o.confidence}`,
    "",
  );
  o.arguments.forEach((a, i) =>
    lines.push(
      wrap(
        `${a.point} [${a.evidence.join(", ")}] strength ${a.strength}/5${a.market_context ? " (market context)" : ""}${flag(a.unverified)}`,
        `  ${i + 1}. `,
      ),
    ),
  );
  lines.push("", wrap(o.weakest_point_of_own_case, "Weakest point: ", "  "));
  if (c.rebuttal) lines.push(...rebuttalLines(c.rebuttal, opponent));
  return lines;
}

function rebuttalLines(r: Rebuttal, opponent: string): string[] {
  return [
    "",
    "Rebuttal:",
    ...r.rebuttals.map((b) =>
      wrap(
        `${b.counter} [${b.evidence.join(", ")}]${flag(b.unverified)}`,
        `  vs ${opponent} ${b.target_argument + 1}: `,
      ),
    ),
    ...r.concessions.map((c) => wrap(c, "  concedes: ")),
  ];
}

/** "Favourable 2, Neutral 1" */
export const voteCount = (v: Verdict) =>
  STANCES.flatMap((s) => {
    const n = v.judge_votes?.filter((x) => x.stance === s).length;
    return n ? [`${s} ${n}`] : [];
  }).join(", ") || "-";

function verdictLines(r: TribunalReport): string[] {
  if (!r.judge) return [heading("VERDICT"), "(no verdict)"];
  const v = r.judge;
  return [
    heading("VERDICT"),
    // Prompts v8+: code sets stance and confidence from the factor weights.
    v.judge_stance
      ? `${v.stance.toUpperCase()}  (confidence ${v.confidence}; factor weights bull ${v.scores.bull}, bear ${v.scores.bear}${v.weight_stance ? ` give ${v.weight_stance}` : ""}; the Judge said ${v.judge_stance})`
      : `${v.stance.toUpperCase()}  (confidence ${v.confidence}, bull ${v.scores.bull}/10, bear ${v.scores.bear}/10)`,
    ...(v.judge_votes
      ? [
          `Votes: ${voteCount(v)}${v.borderline ? " (borderline)" : ""}. Weights per vote: ${v.judge_votes.map((x) => `${x.scores.bull}-${x.scores.bear}${x.published ? "*" : ""}`).join(", ")} (* reasoning shown)`,
        ]
      : []),
    ...(v.kept_stance
      ? [
          `Stance kept from ${v.kept_stance.since.slice(0, 10)}: this run gave ${v.kept_stance.lean} (${v.kept_stance.confidence}), not clearly enough to change it.`,
        ]
      : []),
    ...(v.stance_before_close_score_rule
      ? [
          `Scores too close: recorded as Neutral, the Judge said ${v.stance_before_close_score_rule}.`,
        ]
      : []),
    "",
    wrap(v.summary),
    "",
    v.decisive_factors[0]?.argument === undefined
      ? "Decisive factors:"
      : "Every argument, weighed:",
    ...v.decisive_factors.flatMap((f, i) => [
      wrap(
        `${f.factor} [${f.evidence.join(", ")}] favours ${f.favours}${f.weight === undefined ? "" : `, weight ${f.weight}`}${flag(f.unverified)}`,
        `  ${i + 1}. `,
      ),
      // Reports saved before prompts v6 don't have these.
      ...(f.rebuttal_effect
        ? [
            wrap(
              `rebuttal ${f.rebuttal_effect.replace("_", " ")}: ${f.why_it_stands}`,
              "     ",
            ),
          ]
        : []),
    ]),
    "Would change the view:",
    ...v.what_would_change_view.map((c) =>
      // Reports before prompts v8 stored plain strings.
      typeof c === "string"
        ? wrap(c, "  - ")
        : wrap(`${c.condition} (towards ${c.towards})`, "  - "),
    ),
    "Data limitations:",
    ...(v.data_limitations.length
      ? v.data_limitations.map((t) => wrap(t, "  - "))
      : ["  none stated"]),
  ];
}

/** Everything the checks caught, including problems fixed by a second try. */
export function verificationLines(r: TribunalReport): string[] {
  const lines: string[] = [];
  for (const [step, v] of Object.entries(r.verification)) {
    const describe = (x: typeof v | NonNullable<typeof v.first_attempt>) =>
      [
        ...x.unverified_numbers.map((n) => `number "${n.text}" in ${n.where}`),
        ...x.banned_terms.map((t) => `banned term "${t}"`),
        ...(x.qualifier_mismatches ?? []).map(
          (m) => `"${m.text}" in ${m.where}, should be ${m.expected}`,
        ),
        ...(x.uncompared_words ?? []).map(
          (w) => `"${w.word}" without a comparison in ${w.where}`,
        ),
        ...(x.missing_valuation ?? []).map(
          (w) =>
            `no valuation ${w === "summary" ? "view in the summary" : "argument"}`,
        ),
        ...(x.wrong_comparisons ?? []).map(
          (c) => `"${c.text}" in ${c.where}, but ${c.now}`,
        ),
        ...(x.momentum_factors ?? []).map(
          (w) => `${w} has no facts but price and momentum`,
        ),
        ...(x.weak_conditions ?? []).map(
          (t) => `condition compares nothing: "${t}"`,
        ),
        ...(x.met_conditions ?? []).map(
          (c) => `condition already true (${c.now}): "${c.condition}"`,
        ),
        ...(x.dropped_conditions ?? []).map((t) => `condition dropped: "${t}"`),
        ...(x.one_sided_conditions ? ["conditions point one way only"] : []),
        ...(x.unbalanced_factors
          ? ["all decisive factors favour one side"]
          : []),
        ...(x.rebuttal_checks ?? [])
          .filter((c) => c.verdict !== "supported")
          .map(
            (c) =>
              `rebuttal ${c.verdict.replace("_", " ")} in ${c.where} (${c.reason})`,
          ),
        ...(x.news_checks ?? [])
          .filter((c) => c.verdict !== "supported")
          .map(
            (c) =>
              `news ${c.verdict.replace("_", " ")} in ${c.where} [${c.news.join(", ") || "notes"}] (${c.reason})`,
          ),
        ...(x.limitations_filled
          ? ["no data limitations listed: copied from the pack"]
          : []),
        ...x.removed_citations.map((c) => `removed citation ${c}`),
        ...(x.dropped_items
          ? [`dropped ${x.dropped_items} uncited item(s)`]
          : []),
      ].join("; ");
    if (v.first_attempt)
      lines.push(
        `${step}: first answer had ${describe(v.first_attempt)} -> redone, ${describe(v) ? `still has ${describe(v)}` : "clean"}`,
      );
    else if (describe(v)) lines.push(`${step}: ${describe(v)}`);
  }
  return lines;
}

function evidenceLines(r: TribunalReport): string[] {
  // Only the vote whose reasoning is shown.
  const text = JSON.stringify([
    r.bull,
    r.bear,
    { ...r.judge, judge_votes: undefined },
  ]);
  const used = new Set(text.match(/\b(?:[FN]|NOTE)\d+\b/g) ?? []);
  return [
    heading("EVIDENCE USED"),
    ...r.pack.facts
      .filter((f) => used.has(f.id))
      .map((f) => `  ${f.id.padEnd(4)} ${f.label}: ${f.display}`),
    ...r.pack.news
      .filter((n) => used.has(n.id))
      .map((n) =>
        wrap(`${n.headline} (${n.source}, ${n.date})`, `  ${n.id.padEnd(4)} `),
      ),
    ...r.pack.notes.flatMap((n, i) =>
      used.has(noteId(i)) ? [wrap(n, `  ${noteId(i).padEnd(5)} `)] : [],
    ),
  ];
}

export function formatReport(r: TribunalReport): string {
  const caught = verificationLines(r);
  const models = [...new Set(r.usage.map((u) => `${u.provider}/${u.model}`))];
  const input = r.usage.reduce((s, u) => s + u.input, 0);
  const output = r.usage.reduce((s, u) => s + u.output, 0);
  return [
    `${r.pack.name} (${r.ticker}), data as of ${r.asOf}`,
    `Status: ${r.status}${r.cached ? " (cached)" : ""}`,
    ...sideLines("BULL", r.bull, "bear"),
    ...sideLines("BEAR", r.bear, "bull"),
    ...verdictLines(r),
    ...evidenceLines(r),
    heading("CHECKS"),
    ...(caught.length
      ? caught.map((l) => wrap(l, "  "))
      : ["  nothing caught"]),
    ...r.errors.map((e) => wrap(e, "  ERROR ")),
    "",
    `${r.usage.length} calls, ${input + output} tokens (${input} in, ${output} out), ${(r.durationMs / 1000).toFixed(0)}s, ${models.join(" + ") || "no model"}`,
    "Educational research tool, not investment advice.",
  ].join("\n");
}
