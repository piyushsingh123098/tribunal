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
      expect(err.invalid).toEqual(["B"]);
      expect(err.message).toContain("missing: A");
    }
  });
});
