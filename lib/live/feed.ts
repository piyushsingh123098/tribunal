import type { EventRow } from "./state";

/** Read with the publishable key, straight from the database. No client library, so pages stay light. */
const URL_BASE = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

/** Between looks at the table while Realtime works, and while it doesn't. */
const CALM_MS = 8_000;
const ALONE_MS = 4_000;

/** Longer than any job may take: such a run has died without saying so. */
export const LOST_AFTER_MS = 30 * 60_000;

export type Run = { id: string; ticker: string; created_at: string };

async function read<T>(query: string): Promise<T[]> {
  const res = await fetch(`${URL_BASE}/rest/v1/${query}`, {
    headers: { apikey: KEY ?? "" },
    cache: "no-store",
    signal: AbortSignal.timeout(8_000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as T[];
}

/** This stock's trial, if one is on. */
export async function findRun(ticker: string): Promise<Run | null> {
  const since = new Date(Date.now() - LOST_AFTER_MS).toISOString();
  const rows = await read<Run>(
    `live_runs?select=id,ticker,created_at&ticker=eq.${encodeURIComponent(ticker)}&status=in.(queued,running)&created_at=gte.${since}&limit=1`,
  );
  return rows[0] ?? null;
}

export async function readRun(id: string): Promise<Run | null> {
  const rows = await read<Run>(
    `live_runs?select=id,ticker,created_at&id=eq.${encodeURIComponent(id)}`,
  );
  return rows[0] ?? null;
}

const readRows = (runId: string, after: number) =>
  read<EventRow>(
    `report_events?select=seq,event,created_at&run_id=eq.${runId}&seq=gt.${after}&order=seq`,
  );

/**
 * Follow a run. Realtime only says "there is something new"; the rows always
 * come from the table, so none is missed or out of order, and after a dropped
 * connection it simply reads on. Returns how to stop.
 */
export function follow(
  runId: string,
  onRows: (rows: EventRow[]) => void,
  onConnection: (ok: boolean) => void,
): () => void {
  let last = 0;
  let stopped = false;
  let live = false;
  let reading = false;
  let again = false;
  let timer: ReturnType<typeof setTimeout>;
  let leave = () => {};

  const pull = async () => {
    if (stopped) return;
    // One read at a time; news that arrives meanwhile gets another.
    if (reading) {
      again = true;
      return;
    }
    reading = true;
    clearTimeout(timer);
    try {
      const rows = await readRows(runId, last);
      if (stopped) return;
      onConnection(true);
      if (rows.length) {
        last = rows.at(-1)!.seq;
        onRows(rows);
      }
    } catch {
      if (!stopped) onConnection(false);
    } finally {
      reading = false;
    }
    if (stopped) return;
    if (again) {
      again = false;
      return void pull();
    }
    timer = setTimeout(pull, live ? CALM_MS : ALONE_MS);
  };

  const listen = async () => {
    const { createClient } = await import("@supabase/supabase-js");
    if (stopped) return;
    const client = createClient(URL_BASE!, KEY!, {
      auth: { persistSession: false },
    });
    client
      .channel(`run:${runId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "report_events",
          filter: `run_id=eq.${runId}`,
        },
        () => void pull(),
      )
      .subscribe((status) => {
        live = status === "SUBSCRIBED";
        // Anything stored while it was connecting.
        void pull();
      });
    leave = () => void client.removeAllChannels();
  };

  const wake = () => {
    if (document.visibilityState === "visible") void pull();
  };
  window.addEventListener("online", wake);
  document.addEventListener("visibilitychange", wake);
  void pull();
  // Without Realtime the table is read every few seconds instead.
  listen().catch(() => {});

  return () => {
    stopped = true;
    clearTimeout(timer);
    window.removeEventListener("online", wake);
    document.removeEventListener("visibilitychange", wake);
    leave();
  };
}
