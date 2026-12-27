/**
 * Run the tribunal on the golden stocks (always fresh) and write
 * evals/results/<date>.md with automated checks and every report in full.
 * Nothing reaches the reports table, and so the site (--no-publish, the default).
 *
 *   pnpm eval                    Groq, falling back to Gemini
 *   pnpm eval --publish          also put the reports on the site, as a refresh would
 *   pnpm eval --provider groq    one provider for every agent, no fallback
 */
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { GOLDEN, type GoldenCase } from "@/evals/golden";
import { PROMPT_VERSION } from "@/lib/agents/config";
import { callLLM, callOnly, PROVIDER_NAMES } from "@/lib/agents/llm";
import { runTribunal, type TribunalReport } from "@/lib/agents/tribunal";
import type { Verification } from "@/lib/agents/verify";
import { errorMessage } from "@/lib/data/errors";
import { markdownTable } from "./report";
import {
  formatReport,
  totalTokens,
  voteCount,
  verificationLines,
} from "./tribunal-format";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const { values: args } = parseArgs({
  args: process.argv.slice(2).filter((a) => a !== "--"),
  options: {
    provider: { type: "string" },
    publish: { type: "boolean", default: false },
  },
  allowNegative: true,
});
const provider = PROVIDER_NAMES.find((p) => p === args.provider);
if (args.provider && !provider)
  throw new Error(`--provider must be one of: ${PROVIDER_NAMES.join(", ")}`);

const RESULTS_DIR = "evals/results";
/** Two openings, two rebuttals, one verdict. */
const STEPS_PER_REPORT = 5;

type Result = {
  golden: GoldenCase;
  report: TribunalReport | null;
  error?: string;
};

const sum = (ns: number[]) => ns.reduce((a, b) => a + b, 0);
const pct = (part: number, whole: number) =>
  whole ? `${((100 * part) / whole).toFixed(0)}%` : "n/a";
const steps = (r: TribunalReport) => Object.values(r.verification);
const leftover = (r: TribunalReport, f: (v: Verification) => number) =>
  sum(steps(r).map(f));
const unverified = (r: TribunalReport) =>
  leftover(r, (v) => v.unverified_numbers.length);
const banned = (r: TribunalReport) => leftover(r, (v) => v.banned_terms.length);

/** "groq/openai/gpt-oss-120b x5": which model answered how many calls. */
function modelsUsed(r: TribunalReport): string {
  const calls = new Map<string, number>();
  for (const u of r.usage) {
    const key = `${u.provider}/${u.model}`;
    calls.set(key, (calls.get(key) ?? 0) + 1);
  }
  return [...calls].map(([m, n]) => `${m} x${n}`).join(", ");
}

const checkerTokens = (r: TribunalReport) =>
  sum(
    r.usage.filter((u) => u.agent === "checker").map((u) => u.input + u.output),
  );

/** Every claim the qualifier, comparison or news check objected to, on either try. */
function caughtCases(results: Result[]) {
  return results.flatMap(({ golden, report }) =>
    Object.entries(report?.verification ?? {}).flatMap(([step, last]) => {
      const tries = last.first_attempt
        ? [
            { v: last.first_attempt, outcome: "first try, redone" },
            { v: last, outcome: "kept, flagged" },
          ]
        : [{ v: last, outcome: "kept, flagged" }];
      return tries.flatMap(({ v, outcome }) => [
        ...v.qualifier_mismatches.map((m) => ({
          check: "qualifier",
          cells: [
            golden.ticker,
            step,
            `"${m.text}", should be ${m.expected}`,
            m.claim,
            outcome,
          ],
        })),
        ...(v.wrong_comparisons ?? []).map((c) => ({
          check: "comparison",
          cells: [golden.ticker, step, `but ${c.now}`, c.text, outcome],
        })),
        ...v.news_checks
          .filter((c) => c.verdict !== "supported")
          .map((c) => ({
            check: c.verdict,
            cells: [
              golden.ticker,
              step,
              `${c.verdict.replace("_", " ")} [${c.news.join(", ")}]: ${c.reason}`,
              c.claim,
              outcome,
            ],
          })),
      ]);
    }),
  );
}

function caughtTable(results: Result[]): string {
  const cases = caughtCases(results);
  return cases.length
    ? markdownTable(
        ["Stock", "Step", "Problem", "Claim", "Outcome"],
        cases.map((c) => c.cells.map((x) => x.replaceAll("|", "/"))),
      )
    : "None.";
}

/** Comparisons with peers or sector norms, which the pack has no data for. Admitting the gap is fine. */
const PEER_CLAIM =
  /\b(?:peers?|(?:sector|industry|peer)[- ](?:average|typical|norms?|benchmarks?|multiples?)|typical\b[^.]*\b(?:multiples?|levels|valuations?)|(?:high|low|elevated|modest|cheap) for an? )/i;
const ADMITS_GAP =
  /\b(?:no|not|without|lacks?|lacking|missing|absen\w+|unavailable|cannot|can't|unsupported)\b/i;

function peerClaims(r: TribunalReport): string[] {
  const { bull, bear, judge } = r;
  return [bull, bear]
    .flatMap((c) => [
      c.opening?.thesis ?? "",
      ...(c.opening?.arguments.map((a) => a.point) ?? []),
      ...(c.rebuttal?.rebuttals.map((b) => b.counter) ?? []),
    ])
    .concat(
      judge?.summary ?? "",
      judge?.decisive_factors.map((f) => f.why_it_stands) ?? [],
    )
    .filter((t) => PEER_CLAIM.test(t) && !ADMITS_GAP.test(t));
}

/** Never overwrite an earlier run from the same day. */
function resultPath(): string {
  const day = new Date().toLocaleDateString("en-CA", {
    timeZone: "Asia/Kolkata",
  });
  for (let n = 1; ; n++) {
    const path = `${RESULTS_DIR}/${day}${n > 1 ? `-${n}` : ""}.md`;
    if (!existsSync(path)) return path;
  }
}

function targetsTable(results: Result[]): string {
  const reports = results.flatMap((r) => (r.report ? [r.report] : []));
  const all = reports.flatMap(steps);
  const tried = all.flatMap((v) =>
    v.first_attempt ? [v.first_attempt, v] : [v],
  );
  const firstTries = all.map((v) => v.first_attempt ?? v);
  const valid = sum(firstTries.map((v) => v.valid_citations));
  const removed = sum(firstTries.map((v) => v.removed_citations.length));
  const expected = results.length * STEPS_PER_REPORT;
  const rejected = sum(
    reports.flatMap((r) => r.usage.map((u) => u.invalid_replies)),
  );
  const replies = sum(reports.map((r) => r.usage.length)) + rejected;
  const avgUnverified = sum(reports.map(unverified)) / (reports.length || 1);
  const bannedLeft = sum(reports.map(banned));
  const stances = new Set(reports.flatMap((r) => r.judge?.stance ?? []));
  const extra = results.flatMap(({ golden, report, error }) => {
    const wrong = report ? golden.check?.(report) : (error ?? "no report");
    return wrong ? [`${golden.ticker}: ${wrong}`] : [];
  });
  const row = (what: string, got: string, target: string, ok: boolean) => [
    what,
    got,
    target,
    ok ? "pass" : "FAIL",
  ];
  return markdownTable(
    ["Check", "Result", "Target", ""],
    [
      row(
        "Agent outputs that fit the schema",
        `${pct(all.length, expected)} (${all.length}/${expected})`,
        "100%",
        all.length === expected,
      ),
      [
        "Replies that fit first time",
        `${pct(replies - rejected, replies)} (${rejected} rejected)`,
        "-",
        "",
      ],
      row(
        "Valid citations after cleanup",
        all.every((v) => v.valid_citations > 0)
          ? "100%"
          : "some steps have none",
        "100%",
        all.every((v) => v.valid_citations > 0),
      ),
      [
        "Valid citations as written by the model",
        `${pct(valid, valid + removed)} (${removed} removed)`,
        "-",
        "",
      ],
      row(
        "Unverified numbers left, per report",
        avgUnverified.toFixed(1),
        "at most 1",
        avgUnverified <= 1,
      ),
      row("Banned terms left", String(bannedLeft), "0", bannedLeft === 0),
      [
        "Wrong qualifiers (forward, QoQ, YTD...): caught / left",
        `${sum(firstTries.map((v) => v.qualifier_mismatches.length))} / ${sum(all.map((v) => v.qualifier_mismatches.length))}`,
        "-",
        "",
      ],
      [
        "News claims checked / not supported / partly / unchecked",
        [
          sum(tried.map((v) => v.news_checks.length)),
          ...["not_supported", "partly", "unchecked"].map((verdict) =>
            sum(
              tried.map(
                (v) =>
                  v.news_checks.filter((c) => c.verdict === verdict).length,
              ),
            ),
          ),
        ].join(" / "),
        "-",
        "",
      ],
      [
        "News check tokens per report",
        `${Math.round(sum(reports.map(checkerTokens)) / Math.max(reports.length, 1))} of ${Math.round(sum(reports.map(totalTokens)) / Math.max(reports.length, 1))}`,
        "-",
        "",
      ],
      ...(
        [
          [
            "Comparison words with no comparison",
            (v) => v.uncompared_words?.length ?? 0,
          ],
          [
            "Missing valuation argument or view",
            (v) => v.missing_valuation?.length ?? 0,
          ],
          [
            "Comparisons the wrong way round",
            (v) => v.wrong_comparisons?.length ?? 0,
          ],
          [
            "Weak or one-sided conditions",
            (v) =>
              (v.weak_conditions?.length ?? 0) +
              (v.one_sided_conditions ? 1 : 0),
          ],
          ["Conditions already true", (v) => v.met_conditions?.length ?? 0],
          [
            "Conditions dropped after the redo",
            (v) => v.dropped_conditions?.length ?? 0,
          ],
          [
            "Rebuttals misdescribed by the Judge",
            (v) =>
              (v.rebuttal_checks ?? []).filter(
                (c) => c.verdict === "not_supported",
              ).length,
          ],
        ] as [string, (v: Verification) => number][]
      ).map(([label, count]): string[] => [
        `${label}: caught / left`,
        `${sum(firstTries.map(count))} / ${sum(all.map(count))}`,
        "-",
        "",
      ]),
      [
        "Code stance agrees with the Judge's own",
        `${reports.filter((r) => r.judge?.judge_stance && r.judge.judge_stance === (r.judge.weight_stance ?? r.judge.stance)).length}/${reports.filter((r) => r.judge?.judge_stance).length}`,
        "-",
        "",
      ],
      row(
        "Different stances",
        [...stances].join(", ") || "none",
        "not all identical",
        stances.size > 1,
      ),
      [
        "Peer or sector comparisons the pack can't support",
        String(sum(reports.map((r) => peerClaims(r).length))),
        "-",
        "",
      ],
      row(
        "Stock-specific checks",
        extra.join("; ") || "ok",
        "ok",
        !extra.length,
      ),
    ],
  );
}

function summaryTable(results: Result[]): string {
  return markdownTable(
    [
      "Stock",
      "Status",
      "Stance",
      "Weights give",
      "Judge said",
      "Votes",
      "Borderline",
      "Confidence",
      "Bull",
      "Bear",
      "Redone",
      "Unverified left",
      "Tokens",
      "Seconds",
      "Models",
    ],
    results.map(({ golden, report: r, error }) =>
      r
        ? [
            golden.ticker,
            r.status,
            r.judge?.stance ?? "-",
            r.judge?.weight_stance ?? "-",
            r.judge?.judge_stance ?? "-",
            r.judge ? voteCount(r.judge) : "-",
            r.judge?.borderline ? "yes" : "no",
            r.judge?.confidence ?? "-",
            r.judge?.scores.bull ?? "-",
            r.judge?.scores.bear ?? "-",
            steps(r).filter((v) => v.first_attempt).length,
            unverified(r),
            totalTokens(r),
            Math.round(r.durationMs / 1000),
            modelsUsed(r),
          ]
        : [
            golden.ticker,
            `error: ${error}`,
            "-",
            "-",
            "-",
            "-",
            "-",
            "-",
            "-",
            "-",
            0,
            0,
            0,
            0,
            "-",
          ],
    ),
  );
}

function sideBySide(results: Result[]): string {
  const judged = results.flatMap(({ golden, report }) =>
    report?.judge ? [{ ticker: golden.ticker, v: report.judge }] : [],
  );
  const row = (
    name: string,
    f: (v: (typeof judged)[number]["v"]) => string,
  ) => [name, ...judged.map((j) => f(j.v))];
  return markdownTable(
    ["", ...judged.map((j) => j.ticker)],
    [
      row(
        "Stance",
        (v) =>
          `**${v.stance}** (${v.confidence}; weights give ${v.weight_stance ?? v.stance}, Judge said ${v.judge_stance ?? v.stance})`,
      ),
      row(
        "Factor weights",
        (v) => `bull ${v.scores.bull}, bear ${v.scores.bear}`,
      ),
      row("Summary", (v) => v.summary),
      ...(["bull", "bear"] as const).map((side) =>
        row(`${side} arguments, weighed`, (v) =>
          v.decisive_factors
            .filter((f) => f.favours === side)
            .map(
              (f) =>
                `${f.weight}: ${f.factor} [${f.evidence.join(", ")}] (rebuttal ${f.rebuttal_effect.replace("_", " ")}: ${f.why_it_stands})`,
            )
            .join("<br>"),
        ),
      ),
      row("Would change the view", (v) =>
        v.what_would_change_view
          .map((c) =>
            typeof c === "string" ? c : `${c.condition} (towards ${c.towards})`,
          )
          .join("; "),
      ),
      row("Data limitations", (v) => v.data_limitations.join("; ") || "none"),
    ],
  );
}

function render(results: Result[]): string {
  const reports = results.flatMap((r) => (r.report ? [r.report] : []));
  const caught = reports.flatMap((r) =>
    verificationLines(r).map((l) => `- **${r.ticker}** ${l}`),
  );
  const tokens = sum(reports.map(totalTokens));
  return [
    `# Eval, prompts ${PROMPT_VERSION}`,
    `Run ${new Date().toISOString()}. Provider: ${provider ? `${provider} only` : "groq, then gemini"}. Total ${tokens} tokens, ${Math.round(tokens / (reports.length || 1))} per report on average.`,
    "## Targets",
    targetsTable(results),
    "## Reports",
    summaryTable(results),
    "## Verdicts side by side",
    sideBySide(results),
    "## What verification caught",
    caught.join("\n") || "Nothing.",
    "## Claims the qualifier, comparison and news checks caught",
    caughtTable(results),
    "## Full reports",
    ...reports.map(
      (r) => `### ${r.ticker}\n\n\`\`\`text\n${formatReport(r)}\n\`\`\``,
    ),
  ].join("\n\n");
}

async function main() {
  const results: Result[] = [];
  const llm = provider ? callOnly(provider) : callLLM;
  console.log(
    args.publish
      ? "Publishing: these reports will be on the site."
      : "Not publishing: results go to evals/results only.",
  );
  for (const [i, golden] of GOLDEN.entries()) {
    console.log(`[${i + 1}/${GOLDEN.length}] ${golden.ticker} (${golden.why})`);
    try {
      const report = await runTribunal(golden.ticker, {
        force: true,
        // The site shows a stock's newest report. One that gets there must keep
        // the published stance unless it is clear, like any other refresh.
        save: args.publish,
        steady: args.publish,
        llm,
      });
      console.log(
        `    ${report.status}: ${report.judge?.stance ?? "no verdict"}, ${totalTokens(report)} tokens, ${Math.round(report.durationMs / 1000)}s`,
      );
      results.push({ golden, report });
    } catch (e) {
      results.push({ golden, report: null, error: errorMessage(e) });
    }
  }
  mkdirSync(RESULTS_DIR, { recursive: true });
  const path = resultPath();
  writeFileSync(path, `${render(results)}\n`);
  console.log(
    `\n${targetsTable(results)}\n\n${summaryTable(results)}\n\nWrote ${path}`,
  );
}

main().catch((e: unknown) => {
  console.error(e);
  process.exitCode = 1;
});
