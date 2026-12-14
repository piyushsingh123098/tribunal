import { describe, expect, it } from "vitest";
import { parseIngestArgs } from "./ingest-args";

describe("parseIngestArgs", () => {
  it("defaults to no force and all tickers", () => {
    expect(parseIngestArgs([], {})).toEqual({
      ticker: undefined,
      force: false,
    });
  });

  it.each([
    [["--force"]],
    [["-f"]],
    [["--ticker", "IEX", "--force"]],
    [["--force", "--ticker", "IEX"]],
    [["--", "--force"]], // pnpm ingest -- --force
  ])("enables force for %j", (argv) => {
    expect(parseIngestArgs(argv, {}).force).toBe(true);
  });

  it("enables force when npm swallowed the flag (npm run ingest --force)", () => {
    expect(parseIngestArgs([], { npm_config_force: "true" }).force).toBe(true);
    expect(parseIngestArgs([], { npm_config_force: "" }).force).toBe(false);
  });

  it("reads the ticker", () => {
    expect(parseIngestArgs(["-t", "IEX"], {}).ticker).toBe("IEX");
  });
});
