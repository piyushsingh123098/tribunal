import { readdirSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";
import shown from "./eval.json";

const DIR = "evals/results";
/** "2026-12-22-8.md" sorts after "2026-12-22-7.md" and "2026-12-22.md". */
const order = (f: string) => {
  const [, date, n] = f.match(/^(\d{4}-\d{2}-\d{2})(?:-(\d+))?\.md$/)!;
  return `${date}-${(n ?? "1").padStart(3, "0")}`;
};

it("shows the numbers of the newest eval, as its results file has them", () => {
  const newest = readdirSync(DIR)
    .filter((f) => /^\d{4}/.test(f))
    .sort((a, b) => order(a).localeCompare(order(b)))
    .at(-1)!;
  const text = readFileSync(`${DIR}/${newest}`, "utf8");
  const cell = (label: string) =>
    text
      .split("\n")
      .find((l) => l.startsWith(`| ${label}`))!
      .split("|")[2]!;
  const numbers = (s: string) => s.match(/\d+(?:\.\d+)?/g)!.map(Number);
  const reports = text
    .split("## Reports")[1]!
    .split("## Verdicts")[0]!
    .split("\n")
    .filter((l) => /completed|failed/.test(l));
  const redone = text
    .split("\n")
    .find((l) => l.startsWith("| Stock | Status"))!
    .split("|")
    .findIndex((c) => c.trim() === "Redone");
  const [claims, unsupported, partly] = numbers(cell("News claims checked"));

  expect(shown).toEqual({
    file: newest,
    date: newest.slice(0, 10),
    version: text.match(/^# Eval, prompts (\S+)/)![1],
    stocks: reports.length,
    answers: numbers(cell("Agent outputs that fit the schema"))[2],
    redone: reports.reduce((sum, l) => sum + Number(l.split("|")[redone]), 0),
    newsClaims: claims,
    misreadings: unsupported,
    partly,
    // The file gives it per report.
    unverifiedNumbers: Math.round(
      numbers(cell("Unverified numbers left"))[0]! * reports.length,
    ),
    bannedTerms: numbers(cell("Banned terms left"))[0],
    tokensPerReport: Number(text.match(/, (\d+) per report/)![1]),
  });
});
