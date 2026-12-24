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
import { readFileSync } from "node:fs";
import { DB_PORT, serve, type Row } from "./db";

const SITE = "http://localhost:3100";
const env: NodeJS.ProcessEnv = {
  ...process.env,
  NEXT_PUBLIC_SUPABASE_URL: `http://localhost:${DB_PORT}`,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_smoke-not-a-secret",
  SUPABASE_SECRET_KEY: "sb_secret_smoke-not-a-secret",
  GROQ_API_KEY: "smoke",
  GEMINI_API_KEY: "smoke",
  TELEGRAM_BOT_TOKEN: "smoke",
  TELEGRAM_CHAT_ID: "0",
  // Empty, so that no live trial can be started.
  GITHUB_DISPATCH_TOKEN: "",
  GITHUB_REPO: "",
  SITE_URL: SITE,
};

const NEXT = "node_modules/next/dist/bin/next";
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
  const db = serve(tables).listen(DB_PORT);
  await new Promise((ready, failed) => {
    db.once("listening", ready);
    db.once("error", failed);
  });
  let site: ChildProcess | undefined;
  try {
    if (!args.includes("--no-build")) {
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
