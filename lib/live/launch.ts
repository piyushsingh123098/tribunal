import "server-only";
import { spawn } from "node:child_process";
import { getLiveEnv } from "@/lib/env.live";

const TIMEOUT_MS = 10_000;
const WORKFLOW = "live-run.yml";

export type Launch = (runId: string) => Promise<void>;

/** Ask GitHub to run the job. Only workflows on `main` can be started this way. */
function onGitHub(token: string, repo: string): Launch {
  return async (runId) => {
    const res = await fetch(
      `https://api.github.com/repos/${repo}/actions/workflows/${WORKFLOW}/dispatches`,
      {
        method: "POST",
        headers: {
          accept: "application/vnd.github+json",
          authorization: `Bearer ${token}`,
          "x-github-api-version": "2022-11-28",
        },
        body: JSON.stringify({ ref: "main", inputs: { run: runId } }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      },
    );
    if (!res.ok) throw new Error(`github dispatch: HTTP ${res.status}`);
  };
}

/** The same job on this computer, for development. */
const onThisComputer: Launch = async (runId) => {
  spawn(
    process.execPath,
    [
      "node_modules/tsx/dist/cli.mjs",
      "--conditions=react-server",
      "scripts/live-run.ts",
      "--run",
      runId,
    ],
    { stdio: "inherit", windowsHide: true },
  ).on("error", (e) => console.error(`live run ${runId}:`, e));
};

/** How to start a run here, or null when live trials are closed. */
export function getLaunch(): Launch | null {
  const env = getLiveEnv();
  const where =
    env.LIVE_RUNS ??
    (process.env.NODE_ENV === "development" ? "local" : "github");
  if (where === "local") return onThisComputer;
  return env.GITHUB_DISPATCH_TOKEN && env.GITHUB_REPO
    ? onGitHub(env.GITHUB_DISPATCH_TOKEN, env.GITHUB_REPO)
    : null;
}
