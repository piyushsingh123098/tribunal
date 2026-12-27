import "server-only";
import type { z } from "zod";
import { errorMessage } from "@/lib/data/errors";
import { buildDataPack, toPromptText, type DataPack } from "@/lib/data/pack";
import { getAdminClient, type AdminClient } from "@/lib/db/server";
import type { Database, Json } from "@/lib/db/types";
import { PROMPT_VERSION, type AgentRole, type LLMRole } from "./config";
import {
  couldChange,
  holdStance,
  JUDGE_VOTES,
  needsMoreVotes,
  publishVotes,
  type Published,
} from "./reasoning";
import {
  checkNewsClaims,
  checkRebuttalDescriptions,
  type NewsClaim,
} from "./entailment";
import { callChecker, callLLM, type CallLLM, type LLMResult } from "./llm";
import { BEAR_SYSTEM } from "./prompts/bear";
import { BULL_SYSTEM } from "./prompts/bull";
import { JUDGE_SYSTEM } from "./prompts/judge";
import {
  opponentOf,
  rebuttalSystem,
  renderOpening,
  renderRebuttal,
  type Side,
} from "./prompts/shared";
import {
  openingSchema,
  rebuttalSchema,
  verdictInput,
  type Opening,
  type Rebuttal,
  type Verdict,
} from "./schemas";
import {
  dropInvalidConditions,
  misdescribedRebuttals,
  needsRegeneration,
  unsupportedNews,
  verificationFeedback,
  verifyOpening,
  verifyRebuttal,
  verifyVerdict,
  type Verification,
  type Verified,
} from "./verify";

export type ReportStatus =
  "running" | "completed" | "completed_with_warnings" | "failed";
export type Round = "opening" | "rebuttal" | "verdict";
export type AgentOutput = Opening | Rebuttal | Verdict;
export type SideCase = { opening?: Opening; rebuttal?: Rebuttal };

export type StepVerification = Verification & {
  /** Problems still in the saved output. */
  warnings: boolean;
  /** What the first answer got wrong, when the agent had to redo it. */
  first_attempt?: Verification;
};

export type CallUsage = {
  /** "checker" is the news check on the agent whose round it is. */
  agent: LLMRole;
  round: Round;
  provider: string;
  model: string;
  input: number;
  output: number;
  latency_ms: number;
  invalid_replies: number;
};

export type TribunalReport = {
  /** Null when the report could not be saved. */
  id: string | null;
  ticker: string;
  asOf: string;
  status: ReportStatus;
  cached: boolean;
  pack: DataPack;
  bull: SideCase;
  bear: SideCase;
  judge: Verdict | null;
  /** Keyed "bull.opening", "judge.verdict", ... */
  verification: Record<string, StepVerification>;
  usage: CallUsage[];
  durationMs: number;
  errors: string[];
};

export type TribunalEvent =
  | { type: "pack_ready"; ticker: string; asOf: string }
  // `vote` is 1 to 3 on the Judge's events: it rules up to three times.
  | { type: "agent_started"; agent: AgentRole; round: Round; vote?: number }
  | {
      type: "agent_done";
      agent: AgentRole;
      round: Round;
      output: AgentOutput;
      vote?: number;
    }
  | {
      type: "verification";
      agent: AgentRole;
      round: Round;
      result: Verification;
      regenerating: boolean;
      vote?: number;
    }
  | { type: "verdict"; verdict: Verdict }
  | { type: "saved"; id: string; status: ReportStatus; cached: boolean }
  | { type: "error"; message: string; agent?: AgentRole; round?: Round };

export type TribunalOptions = {
  force?: boolean;
  /** Always hold every vote, to measure how often they agree. */
  allVotes?: boolean;
  /** A scheduled refresh: the published stance changes only on a clear ruling. */
  steady?: boolean;
  /** False keeps the report out of the database, and so off the site: for evals. */
  save?: boolean;
  onEvent?: (e: TribunalEvent) => void;
  /** Injected in tests. */
  db?: AdminClient;
  llm?: CallLLM;
  checker?: CallLLM;
};

type ReportRow = Database["public"]["Tables"]["reports"]["Row"];
type ModelInfo = { prompt_version: string; models: string[]; errors: string[] };

const toJson = (v: unknown) => JSON.parse(JSON.stringify(v)) as Json;

// ---------------------------------------------------------------- one agent step

type Step<T> = {
  agent: AgentRole;
  round: Round;
  system: string;
  user: string;
  schema: z.ZodType<T>;
  verify: (output: T) => Verified<T>;
  /** Cited items left after cleanup, and how many the format needs. */
  items: (output: T) => number;
  minItems: number;
  /** Which of the Judge's votes this is. */
  vote?: number;
  /** Last clean-up of an answer that had to be redone. */
  afterRedo?: (v: Verified<T>) => Verified<T>;
  /** A further model check after the news check, e.g. on the Judge's account of rebuttals. */
  extraCheck?: (
    v: Verified<T>,
    onCall: (r: LLMResult<unknown>) => void,
  ) => Promise<Verified<T>>;
};

type RunContext = {
  llm: CallLLM;
  checker: CallLLM;
  emit: (e: TribunalEvent) => void;
  report: TribunalReport;
  allVotes: boolean;
  /** The published stance to keep unless this run is clear, on a scheduled refresh. */
  previous: Published | null;
};

const problems = (v: Verification) =>
  v.unverified_numbers.length +
  v.banned_terms.length +
  v.qualifier_mismatches.length +
  v.uncompared_words.length +
  v.missing_valuation.length +
  (v.wrong_comparisons?.length ?? 0) +
  v.weak_conditions.length +
  v.met_conditions.length +
  (v.dropped_conditions?.length ?? 0) +
  (v.one_sided_conditions ? 1 : 0) +
  unsupportedNews(v).length +
  misdescribedRebuttals(v).length +
  v.dropped_items;

/** The items of an output that carry evidence, whichever agent wrote it. */
function citedItems(o: AgentOutput) {
  if ("arguments" in o)
    return o.arguments.map((item, i) => ({
      item,
      where: `arguments[${i}]`,
      text: item.point,
    }));
  if ("rebuttals" in o)
    return o.rebuttals.map((item, i) => ({
      item,
      where: `rebuttals[${i}]`,
      text: item.counter,
    }));
  return o.decisive_factors.map((item, i) => ({
    item,
    where: `decisive_factors[${i}]`,
    text: item.factor,
  }));
}

/** The thesis or summary, resting on everything the output cites. */
function proseClaim(o: AgentOutput): NewsClaim[] {
  const evidence = [
    ...new Set(citedItems(o).flatMap(({ item }) => item.evidence)),
  ];
  if ("thesis" in o) return [{ where: "thesis", text: o.thesis, evidence }];
  if ("summary" in o) return [{ where: "summary", text: o.summary, evidence }];
  return [];
}

/** Add the news check to a verified output, flagging every claim it doesn't fully support. */
async function withNewsCheck<T extends AgentOutput>(
  ctx: RunContext,
  { output, result }: Verified<T>,
  onCall: (r: LLMResult<unknown>) => void,
): Promise<Verified<T>> {
  // The Judge's items are the openings' arguments, which were checked there.
  const own = "decisive_factors" in output ? [] : citedItems(output);
  const { checks, call } = await checkNewsClaims(
    ctx.report.pack,
    [
      ...own.map(({ item, where, text }) => ({
        where,
        text,
        evidence: item.evidence,
      })),
      ...proseClaim(output),
    ],
    ctx.checker,
  );
  if (call) onCall(call);
  const doubtful = new Set(
    checks.filter((c) => c.verdict !== "supported").map((c) => c.where),
  );
  const flagged = structuredClone(output);
  for (const { item, where } of citedItems(flagged))
    if (doubtful.has(where)) item.unverified = true;
  return { output: flagged, result: { ...result, news_checks: checks } };
}

/** An answer as the model wrote it, without the fields code adds to a verdict. */
function asWritten(o: AgentOutput): unknown {
  if (!("judge_stance" in o)) return o;
  return {
    stance: o.judge_stance,
    summary: o.summary,
    weights: o.decisive_factors.map((f) => ({
      side: f.favours,
      argument: f.argument,
      rebuttal_effect: f.rebuttal_effect,
      why_it_stands: f.why_it_stands,
      weight: f.weight,
    })),
    what_would_change_view: o.what_would_change_view,
    data_limitations: o.data_limitations,
  };
}

/** Check that each "failed" or "weakened" weight describes the opposing rebuttal as it was. */
async function withRebuttalCheck(
  ctx: RunContext,
  { output, result }: Verified<Verdict>,
  rebuttals: Record<Side, Rebuttal>,
  onCall: (r: LLMResult<unknown>) => void,
): Promise<Verified<Verdict>> {
  const claims = output.decisive_factors.flatMap((f, i) => {
    if (f.rebuttal_effect === "not_answered") return [];
    const from = opponentOf(f.favours);
    const said = rebuttals[from];
    return [
      {
        where: `decisive_factors[${i}]`,
        text: f.why_it_stands,
        // Only what was said about this argument, and what was conceded.
        rebuttal: renderRebuttal(from, {
          ...said,
          rebuttals: said.rebuttals.filter(
            (b) => b.target_argument === f.argument,
          ),
        }),
      },
    ];
  });
  const { checks, call } = await checkRebuttalDescriptions(claims, ctx.checker);
  if (call) onCall(call);
  const wrong = new Set(
    checks.filter((c) => c.verdict === "not_supported").map((c) => c.where),
  );
  const flagged = structuredClone(output);
  flagged.decisive_factors.forEach((f, i) => {
    if (wrong.has(`decisive_factors[${i}]`)) f.unverified = true;
  });
  return { output: flagged, result: { ...result, rebuttal_checks: checks } };
}

/** Where a step's checks are kept. The published vote's move to "judge.verdict". */
const stepKey = (s: { agent: AgentRole; round: Round; vote?: number }) =>
  `${s.agent}.${s.vote ? `vote${s.vote}` : s.round}`;

/**
 * Call one agent and verify its answer. Bad numbers, banned words or too few
 * cited items earn one more try with the problems spelled out; after that the
 * better answer is kept with its flags. Throws if no usable answer came back.
 */
async function runStep<T extends AgentOutput>(
  ctx: RunContext,
  step: Step<T>,
): Promise<T> {
  const { agent, round, system, schema, verify, items, minItems } = step;
  const { emit, report } = ctx;
  const vote = step.vote ? { vote: step.vote } : {};
  emit({ type: "agent_started", agent, round, ...vote });

  const record = (who: LLMRole, r: LLMResult<unknown>) =>
    report.usage.push({
      agent: who,
      round,
      provider: r.provider,
      model: r.model,
      input: r.usage.input,
      output: r.usage.output,
      latency_ms: r.latencyMs,
      invalid_replies: r.invalidReplies,
    });
  const ask = async (user: string): Promise<Verified<T>> => {
    const r = await ctx.llm({ role: agent, system, user, schema });
    record(agent, r);
    const onCheck = (c: LLMResult<unknown>) => record("checker", c);
    const checked = await withNewsCheck(ctx, verify(r.data), onCheck);
    return step.extraCheck ? step.extraCheck(checked, onCheck) : checked;
  };
  const isBad = (v: Verified<T>) =>
    needsRegeneration(v.result) || items(v.output) < minItems;

  let best = await ask(step.user);
  let first: Verification | undefined;
  const regenerate = isBad(best);
  emit({
    type: "verification",
    agent,
    round,
    result: best.result,
    regenerating: regenerate,
    ...vote,
  });

  if (regenerate) {
    first = best.result;
    try {
      const second = await ask(
        `${step.user}\n\nYOUR PREVIOUS ANSWER\n${JSON.stringify(asWritten(best.output))}\n\nIt failed these checks:\n${verificationFeedback(best.result, report.pack)}\nReply with the full corrected JSON object. Change only what is needed.`,
      );
      emit({
        type: "verification",
        agent,
        round,
        result: second.result,
        regenerating: false,
        ...vote,
      });
      if (problems(second.result) <= problems(best.result)) best = second;
    } catch (e) {
      // The first answer is still usable, with its flags.
      emit({ type: "error", agent, round, message: errorMessage(e) });
    }
    if (step.afterRedo) best = step.afterRedo(best);
  }

  if (items(best.output) === 0)
    throw new Error("no argument with a valid citation");
  report.verification[stepKey(step)] = {
    ...best.result,
    warnings:
      isBad(best) ||
      (best.result.dropped_conditions?.length ?? 0) > 0 ||
      best.result.news_checks.some((c) => c.verdict !== "supported"),
    ...(first ? { first_attempt: first } : {}),
  };
  emit({ type: "agent_done", agent, round, output: best.output, ...vote });
  return best.output;
}

// ---------------------------------------------------------------- the debate

/** Run both sides at once. Keeps whatever succeeded; false if either failed. */
async function bothSides(
  ctx: RunContext,
  round: "opening" | "rebuttal",
  run: (side: Side) => Promise<void>,
): Promise<boolean> {
  const sides: Side[] = ["bull", "bear"];
  const results = await Promise.allSettled(sides.map(run));
  results.forEach((r, i) => {
    if (r.status === "rejected") fail(ctx, r.reason, sides[i]!, round);
  });
  return results.every((r) => r.status === "fulfilled");
}

function fail(ctx: RunContext, e: unknown, agent?: AgentRole, round?: Round) {
  const message = errorMessage(e);
  ctx.report.errors.push(agent ? `${agent} ${round}: ${message}` : message);
  ctx.emit({ type: "error", message, agent, round });
}

async function debate(ctx: RunContext): Promise<ReportStatus> {
  const { report } = ctx;
  const { pack } = report;
  const packText = `DATA PACK\n${toPromptText(pack)}`;

  const opened = await bothSides(ctx, "opening", async (side) => {
    report[side].opening = await runStep<Opening>(ctx, {
      agent: side,
      round: "opening",
      system: side === "bull" ? BULL_SYSTEM : BEAR_SYSTEM,
      user: packText,
      schema: openingSchema,
      verify: (o) => verifyOpening(pack, o),
      items: (o) => o.arguments.length,
      minItems: 3,
    });
  });
  const openings = { bull: report.bull.opening, bear: report.bear.opening };
  if (!opened || !openings.bull || !openings.bear) return "failed";
  const opening = { bull: openings.bull, bear: openings.bear };

  const rebutted = await bothSides(ctx, "rebuttal", async (side) => {
    const other = opponentOf(side);
    const targets = opening[other].arguments.length;
    report[side].rebuttal = await runStep<Rebuttal>(ctx, {
      agent: side,
      round: "rebuttal",
      system: rebuttalSystem(side),
      user: `${packText}\n\n${renderOpening(other, opening[other])}`,
      schema: rebuttalSchema(targets),
      verify: (r) => verifyRebuttal(pack, r),
      items: (r) => r.rebuttals.length,
      minItems: Math.min(2, targets),
    });
  });
  const { bull, bear } = report;
  if (!rebutted || !bull.rebuttal || !bear.rebuttal) return "failed";
  const rebuttals = { bull: bull.rebuttal, bear: bear.rebuttal };

  const rule = (vote: number) =>
    runStep<Verdict>(ctx, {
      agent: "judge",
      vote,
      round: "verdict",
      system: JUDGE_SYSTEM,
      user: [
        packText,
        renderOpening("bull", opening.bull),
        renderOpening("bear", opening.bear),
        renderRebuttal("bull", rebuttals.bull),
        renderRebuttal("bear", rebuttals.bear),
      ].join("\n\n"),
      schema: verdictInput(opening, rebuttals),
      verify: (v) => verifyVerdict(pack, v),
      items: (v) => v.decisive_factors.length,
      minItems: 1,
      extraCheck: (v, onCall) => withRebuttalCheck(ctx, v, rebuttals, onCall),
      afterRedo: (v) => dropInvalidConditions(pack, v),
    });
  const rulings = await Promise.allSettled([rule(1)]);
  const [first] = rulings;
  // A clear first vote stands alone; a doubtful or failed one gets the rest,
  // and so does one that would change the published stance.
  if (
    ctx.allVotes ||
    first!.status === "rejected" ||
    needsMoreVotes(first!.value) ||
    (ctx.previous && couldChange(ctx.previous.stance, first!.value))
  ) {
    const more = Array.from({ length: JUDGE_VOTES - 1 }, (_, i) => rule(i + 2));
    rulings.push(...(await Promise.allSettled(more)));
  }
  const votes = rulings.flatMap((r, i) => {
    if (r.status === "rejected") {
      fail(ctx, r.reason, "judge", "verdict");
      return [];
    }
    const key = stepKey({ agent: "judge", round: "verdict", vote: i + 1 });
    const checks = report.verification[key]!;
    delete report.verification[key];
    return [
      {
        verdict: r.value,
        checks,
        problems: problems(checks),
        warnings: checks.warnings,
      },
    ];
  });
  if (votes.length === 0) return "failed";
  const { verdict, chosen } = publishVotes(votes);
  report.judge = ctx.previous ? holdStance(ctx.previous, verdict) : verdict;
  report.verification["judge.verdict"] = votes[chosen]!.checks;
  ctx.emit({ type: "verdict", verdict: report.judge });

  return votes.length < rulings.length ||
    Object.values(report.verification).some((v) => v.warnings)
    ? "completed_with_warnings"
    : "completed";
}

// ---------------------------------------------------------------- storage

function fromRow(row: ReportRow, pack: DataPack): TribunalReport {
  return {
    id: row.id,
    ticker: row.ticker,
    asOf: row.as_of ?? pack.asOf,
    status: row.status as ReportStatus,
    cached: true,
    // Citations point at the pack the agents saw, not at today's.
    pack: (row.data_pack as DataPack | null) ?? pack,
    bull: (row.bull as SideCase | null) ?? {},
    bear: (row.bear as SideCase | null) ?? {},
    judge: row.judge as Verdict | null,
    verification:
      (row.verification as Record<string, StepVerification> | null) ?? {},
    usage: (row.usage as CallUsage[] | null) ?? [],
    durationMs: row.duration_ms ?? 0,
    errors: (row.model_info as ModelInfo | null)?.errors ?? [],
  };
}

async function findCached(db: AdminClient, pack: DataPack) {
  const { data, error } = await db
    .from("reports")
    .select("*")
    .eq("ticker", pack.ticker)
    .eq("as_of", pack.asOf)
    .eq("status", "completed")
    // A report from older prompts has a different verdict format.
    .eq("model_info->>prompt_version", PROMPT_VERSION)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`db read reports: ${error.message}`);
  return data ? fromRow(data, pack) : null;
}

/** The published stance: the one in the newest report the site can show. */
async function findPublished(
  db: AdminClient,
  ticker: string,
): Promise<Published | null> {
  const { data, error } = await db
    .from("reports")
    .select("created_at, judge")
    .eq("ticker", ticker)
    .in("status", ["completed", "completed_with_warnings"])
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`db read published stance: ${error.message}`);
  const judge = data?.judge as Verdict | null | undefined;
  // Prompts before v8 stored another verdict format, which isn't shown.
  if (!judge?.judge_stance) return null;
  const kept = judge.kept_stance;
  return {
    stance: judge.stance,
    since: kept?.since ?? data!.created_at,
    lean: kept?.lean,
  };
}

async function insertRunning(db: AdminClient, pack: DataPack) {
  const { data, error } = await db
    .from("reports")
    .insert({
      ticker: pack.ticker,
      as_of: pack.asOf,
      data_pack: toJson(pack),
      status: "running",
    })
    .select("id")
    .single();
  if (error) throw new Error(`db insert report: ${error.message}`);
  return data.id;
}

async function saveReport(db: AdminClient, id: string, r: TribunalReport) {
  const info: ModelInfo = {
    prompt_version: PROMPT_VERSION,
    models: [...new Set(r.usage.map((u) => `${u.provider}/${u.model}`))],
    errors: r.errors,
  };
  const { error } = await db
    .from("reports")
    .update({
      bull: toJson(r.bull),
      bear: toJson(r.bear),
      judge: r.judge ? toJson(r.judge) : null,
      verification: toJson(r.verification),
      usage: toJson(r.usage),
      model_info: toJson(info),
      duration_ms: r.durationMs,
      status: r.status,
    })
    .eq("id", id);
  if (error) throw new Error(`db save report: ${error.message}`);
}

// ---------------------------------------------------------------- entry point

/**
 * Debate one stock and save the report, unless `save` is false. Returns the stored report when this
 * snapshot was already judged cleanly, unless `force` is set. Agent and
 * storage failures end up in the report, never as an exception; only a stock
 * without data (unknown ticker, never ingested) throws.
 */
export async function runTribunal(
  ticker: string,
  options: TribunalOptions = {},
): Promise<TribunalReport> {
  const { force = false, llm = callLLM, checker = callChecker } = options;
  const emit = options.onEvent ?? (() => {});
  const db = options.db ?? getAdminClient();
  const start = Date.now();

  const pack = await buildDataPack(ticker, db);
  emit({ type: "pack_ready", ticker: pack.ticker, asOf: pack.asOf });

  const report: TribunalReport = {
    id: null,
    ticker: pack.ticker,
    asOf: pack.asOf,
    status: "running",
    cached: false,
    pack,
    bull: {},
    bear: {},
    judge: null,
    verification: {},
    usage: [],
    durationMs: 0,
    errors: [],
  };
  const { allVotes = false, steady = false, save = true } = options;
  const ctx: RunContext = {
    llm,
    checker,
    emit,
    report,
    allVotes,
    previous: null,
  };

  try {
    const cached = force ? null : await findCached(db, pack);
    if (cached) {
      emit({
        type: "saved",
        id: cached.id!,
        status: cached.status,
        cached: true,
      });
      return cached;
    }
    if (steady) ctx.previous = await findPublished(db, pack.ticker);
    if (save) report.id = await insertRunning(db, pack);
  } catch (e) {
    fail(ctx, e);
  }

  try {
    report.status = await debate(ctx);
  } catch (e) {
    fail(ctx, e);
    report.status = "failed";
  }
  report.durationMs = Date.now() - start;

  if (report.id) {
    try {
      await saveReport(db, report.id, report);
      emit({
        type: "saved",
        id: report.id,
        status: report.status,
        cached: false,
      });
    } catch (e) {
      report.id = null;
      fail(ctx, e);
    }
  }
  return report;
}
