/**
 * The smoke tests, from nothing: a stand-in database, a production build that
 * reads it, the server, and a browser. No real key is ever in the environment.
 *
 *   pnpm smoke                 # everything
 *   pnpm smoke --no-build      # with the build of the last run
 *   pnpm smoke -g "404"        # further words go to Playwright
 *
 * Leaves the stand-in's data in .next: run `pnpm build` before `pnpm start`.
 */
import { spawn, type ChildProcess } from "node:child_process";
import { readFileSync, rmSync } from "node:fs";
import { DB_PORT, serve, type Row } from "./db";

const SITE = "http://localhost:3100";
const env: NodeJS.ProcessEnv = {
  ...process.env,
  NEXT_PUBLIC_SUPABASE_URL: `http://localhost:${DB_PORT}`,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_smoke-not-a-secret",
  SUPABASE_SECRET_KEY: "sb_secret_smoke-not-a-secret",
  // Empty: the web app must build and start without the jobs' keys.
  GROQ_API_KEY: "",
  GEMINI_API_KEY: "",
  TELEGRAM_BOT_TOKEN: "",
  TELEGRAM_CHAT_ID: "",
  // Empty, so that no live trial can be started.
  GITHUB_DISPATCH_TOKEN: "",
  GITHUB_REPO: "",
  SITE_URL: SITE,
};

/** The stored report again, as a refresh of CAMS that kept its old stance. */
function keptReport(report: Row): Row {
  const ticker = "CAMS.NS";
  const judge = report.judge as { stance: string };
  const pack = report.data_pack as Row;
  return {
    ...report,
    id: "kept",
    ticker,
    data_pack: { ...pack, ticker, name: "CAMS Limited" },
    judge: {
      ...judge,
      stance: "Neutral",
      confidence: "low",
      kept_stance: {
        lean: judge.stance,
        confidence: "medium",
        since: "2026-12-18T14:00:00Z",
      },
    },
  };
}

/** A stock off the docket with all its figures and no headlines. */
function addThinStock(tables: Record<string, Row[]>) {
  const ticker = "BAJFINANCE.NS";
  for (const table of ["stocks", "snapshots", "price_history"])
    tables[table]!.push(
      ...tables[table]!.filter((r) => r.ticker === "TCS.NS").map((r) => ({
        ...r,
        ticker,
        ...(table === "stocks" ? { name: "Bajaj Finance Limited" } : {}),
      })),
    );
}

const NEXT = "node_modules/next/dist/bin/next";
/**
 * Next keeps query results between builds. Without this the tests would see the
 * last run's rows, and the next real build could see the stand-in's.
 */
const forgetData = () =>
  rmSync(".next/cache/fetch-cache", { recursive: true, force: true });
const start = (...args: string[]) =>
  spawn(process.execPath, args, { env, stdio: "inherit" });
const ended = (child: ChildProcess) =>
  new Promise<number>((done) => child.on("exit", (code) => done(code ?? 1)));

async function answers(url: string) {
  for (let i = 0; i < 100; i++) {
    if (
      await fetch(url).then(
        (r) => r.ok,
        () => false,
      )
    )
      return;
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`${url} doesn't answer`);
}

async function main(): Promise<number> {
  const args = process.argv.slice(2);
  const tables = JSON.parse(
    readFileSync("tests/smoke/db.json", "utf8"),
  ) as Record<string, Row[]>;
  tables.reports!.push(keptReport(tables.reports![0]!));
  addThinStock(tables);
  const db = serve(tables).listen(DB_PORT);
  await new Promise((ready, failed) => {
    db.once("listening", ready);
    db.once("error", failed);
  });
  let site: ChildProcess | undefined;
  try {
    if (!args.includes("--no-build")) {
      forgetData();
      const code = await ended(start(NEXT, "build"));
      if (code) return code;
    }
    site = start(NEXT, "start", "-p", "3100");
    await answers(SITE);
    return await ended(
      start(
        "node_modules/@playwright/test/cli.js",
        "test",
        ...args.filter((a) => a !== "--no-build"),
      ),
    );
  } finally {
    site?.kill();
    forgetData();
    db.closeAllConnections();
    db.close();
  }
}

main().then(
  (code) => (process.exitCode = code),
  (e: unknown) => {
    console.error(e);
    process.exitCode = 1;
  },
);
