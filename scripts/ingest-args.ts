import { parseArgs } from "node:util";

export type IngestArgs = { ticker: string | undefined; force: boolean };

/**
 * Parse `pnpm ingest` arguments. `--force` can be swallowed by the package
 * manager (e.g. `npm run ingest --force` treats it as npm's own flag and
 * only exposes it as npm_config_force=true), so that env var counts too.
 */
export function parseIngestArgs(
  argv: string[] = process.argv.slice(2),
  env: Record<string, string | undefined> = process.env,
): IngestArgs {
  const { values } = parseArgs({
    args: argv.filter((a) => a !== "--"),
    options: {
      ticker: { type: "string", short: "t" },
      force: { type: "boolean", short: "f", default: false },
    },
  });
  return {
    ticker: values.ticker,
    force: values.force === true || env.npm_config_force === "true",
  };
}
