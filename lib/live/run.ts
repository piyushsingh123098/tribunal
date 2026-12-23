import "server-only";
import { runTribunal, type TribunalEvent } from "@/lib/agents/tribunal";
import { errorMessage } from "@/lib/data/errors";
import { ingestTicker } from "@/lib/data/ingest";
import { buildDataPack } from "@/lib/data/pack";
import { SHOWCASE_TICKERS } from "@/lib/data/showcase";
import type { AdminClient } from "@/lib/db/server";
import type { Json } from "@/lib/db/types";
import { toPackView } from "@/lib/view/report";
import { toLiveEvent, type FailReason, type LiveEvent } from "./events";

/** Numbers the events and stores them one after another, so none is seen early. */
function recorder(db: AdminClient, runId: string) {
  let seq = 0;
  let queue: Promise<void> = Promise.resolve();
  const store = async (row: { seq: number; event: NonNullable<Json> }) => {
    for (let attempt = 1; ; attempt++) {
      const { error } = await db
        .from("report_events")
        // A retry after a lost answer finds the row already there.
        .upsert(
          { run_id: runId, ...row },
          { onConflict: "run_id,seq", ignoreDuplicates: true },
        );
      if (!error) return;
      console.error(`event ${row.seq}, attempt ${attempt}: ${error.message}`);
      if (attempt === 3) return;
      await new Promise((r) => setTimeout(r, attempt * 1_000));
    }
  };
  return {
    record(event: LiveEvent) {
      const row = { seq: ++seq, event: event as unknown as NonNullable<Json> };
      queue = queue.then(() => store(row));
    },
    settled: () => queue,
  };
}

export type LiveRun = { ticker: string; saved: boolean };

/**
 * Hold a claimed live trial: fetch data if the stock needs it, run the engine,
 * and store every event for the page. The engine itself saves the report.
 */
export async function holdLiveTrial(
  runId: string,
  db: AdminClient,
  {
    tribunal = runTribunal,
    ingest = ingestTicker,
    pack: readPack = buildDataPack,
  } = {},
): Promise<LiveRun> {
  const claimed = await db
    .from("live_runs")
    .update({ status: "running" })
    .eq("id", runId)
    .eq("status", "queued")
    .select("ticker")
    .maybeSingle();
  if (claimed.error) throw new Error(`db start run: ${claimed.error.message}`);
  if (!claimed.data) throw new Error(`run ${runId} isn't waiting to start`);
  const { ticker } = claimed.data;
  const { record, settled } = recorder(db, runId);

  /** Close the run. The last event goes out after its status is set. */
  const close = async (
    last: LiveEvent,
    row: { counts?: boolean; report_id?: string | null } = {},
  ): Promise<LiveRun> => {
    const saved = last.type === "saved";
    const { error } = await db
      .from("live_runs")
      .update({
        status: saved ? "done" : "failed",
        finished_at: new Date().toISOString(),
        ...row,
      })
      .eq("id", runId);
    if (error) console.error(`db close run: ${error.message}`);
    record(last);
    await settled();
    return { ticker, saved };
  };
  const fail = (reason: FailReason, counts = true) =>
    close({ type: "failed", reason }, { counts });

  let debating = false;
  try {
    // The docket's stocks are updated every evening; others only for a trial.
    if (!SHOWCASE_TICKERS.includes(ticker)) {
      record({ type: "gathering" });
      const { errors } = await ingest(ticker, { db });
      for (const e of errors) console.error(`ingest ${ticker}: ${e}`);
    }
    const pack = await readPack(ticker, db);
    if (!pack.facts.length) return await fail("no_data", false);
    record({ type: "pack", pack: toPackView(pack) });

    debating = true;
    const onEvent = (e: TribunalEvent) => {
      if (e.type === "error")
        console.error(`${e.agent ?? "run"}: ${e.message}`);
      const event = toLiveEvent(e);
      if (event) record(event);
    };
    const report = await tribunal(ticker, { onEvent, db });
    if (!report.judge || report.status === "failed")
      return await fail("debate");
    if (!report.id) return await fail("storage");
    return await close({ type: "saved" }, { report_id: report.id });
  } catch (e) {
    console.error(errorMessage(e));
    return fail(debating ? "debate" : "no_data", debating);
  }
}
