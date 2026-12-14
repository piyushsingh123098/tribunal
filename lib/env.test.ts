import { describe, expect, it } from "vitest";
import { z } from "zod";
import { EnvValidationError, parseEnv } from "./env.shared";

const schema = z.object({ A: z.string().min(1), B: z.url() });

describe("parseEnv", () => {
  it("returns parsed values when valid", () => {
    expect(parseEnv(schema, { A: "x", B: "https://example.com" })).toEqual({
      A: "x",
      B: "https://example.com",
    });
  });

  it("names every missing or invalid variable", () => {
    try {
      parseEnv(schema, { A: "", B: "not-a-url" });
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(EnvValidationError);
      const err = e as EnvValidationError;
      expect(err.missing).toEqual(["A"]);
      expect(err.invalid).toHaveLength(1);
      expect(err.invalid[0]).toMatch(/^B \(/);
      expect(err.message).toContain("missing: A");
    }
  });

  it("rejects Supabase keys with the wrong prefix", () => {
    const keys = z.object({
      K: z.string().startsWith("sb_secret_", "must start with sb_secret_"),
    });
    expect(() => parseEnv(keys, { K: "sb_publishable_abc" })).toThrow(
      "invalid: K (must start with sb_secret_)",
    );
    expect(parseEnv(keys, { K: "sb_secret_abc" })).toEqual({
      K: "sb_secret_abc",
    });
  });
});
