import type { z } from "zod";

export class EnvValidationError extends Error {
  constructor(
    public readonly missing: string[],
    public readonly invalid: string[],
  ) {
    const parts: string[] = [];
    if (missing.length) parts.push(`missing: ${missing.join(", ")}`);
    if (invalid.length) parts.push(`invalid: ${invalid.join(", ")}`);
    super(
      `Environment validation failed (${parts.join("; ")}). ` +
        "Set them in .env.local (see .env.example).",
    );
    this.name = "EnvValidationError";
  }
}

/** Parse an env object, throwing one readable error that names every bad variable. */
export function parseEnv<S extends z.ZodObject>(
  schema: S,
  source: Record<string, string | undefined>,
): z.infer<S> {
  // Treat empty strings as missing so a blank line in .env.local is caught.
  const cleaned = Object.fromEntries(
    Object.entries(source).map(([k, v]) => [k, v === "" ? undefined : v]),
  );
  const result = schema.safeParse(cleaned);
  if (result.success) return result.data;

  const missing = new Set<string>();
  const invalid = new Map<string, string>();
  for (const issue of result.error.issues) {
    const key = String(issue.path[0] ?? "?");
    if (cleaned[key] === undefined) missing.add(key);
    // Report the rule, never the value: env values may be secrets.
    else if (!invalid.has(key)) invalid.set(key, `${key} (${issue.message})`);
  }
  throw new EnvValidationError([...missing], [...invalid.values()]);
}
