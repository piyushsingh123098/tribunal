import "server-only";
import { z } from "zod";
import { parseEnv } from "./env.shared";

const count = (byDefault: number) =>
  z.coerce.number().int().min(0).max(50).default(byDefault);

/** Live trials (docs/adr/001-live-runs.md). All optional: without them the button is closed. */
export const liveSchema = z.object({
  /** Fine-grained token for this repository, "Actions: read and write". */
  GITHUB_DISPATCH_TOKEN: z.string().min(20).optional(),
  GITHUB_REPO: z
    .string()
    .regex(/^[\w.-]+\/[\w.-]+$/)
    .optional(),
  /** "local" starts the job on this computer instead. The default in development. */
  LIVE_RUNS: z.enum(["github", "local"]).optional(),
  /** Keys the hashes of visitors' addresses. */
  VISITOR_HASH_SALT: z.string().min(32).optional(),
  LIVE_RUNS_PER_DAY: count(3),
  LIVE_RUNS_PER_VISITOR: count(2),
});

export type LiveEnv = z.infer<typeof liveSchema>;

let env: LiveEnv | undefined;

export function getLiveEnv(): LiveEnv {
  env ??= parseEnv(liveSchema, process.env);
  return env;
}
