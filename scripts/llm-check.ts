/**
 * Check the LLM keys and models: list what each provider offers, then send
 * one tiny prompt to each configured model.
 *
 *   pnpm llm:check
 */
import { existsSync } from "node:fs";
import { GEMINI, GROQ } from "@/lib/agents/config";
import {
  geminiProvider,
  groqProvider,
  listGeminiModels,
  listGroqModels,
} from "@/lib/agents/providers";
import { errorMessage } from "@/lib/data/errors";
import { textTable } from "./report";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const CHECKS = [
  {
    provider: groqProvider(GROQ.model),
    model: GROQ.model,
    list: listGroqModels,
  },
  ...[GEMINI.model, GEMINI.backupModel].map((model) => ({
    provider: geminiProvider(model),
    model,
    list: listGeminiModels,
  })),
];

async function check({ provider, model, list }: (typeof CHECKS)[number]) {
  let listed = "no";
  let models: string[] = [];
  try {
    models = await list();
    if (models.includes(model)) listed = "yes";
  } catch (e) {
    listed = errorMessage(e);
  }
  const start = Date.now();
  try {
    const { usage } = await provider.complete({
      system: "Reply with JSON only.",
      turns: [{ role: "user", content: 'Return {"ok": true}' }],
      temperature: 0,
      maxOutputTokens: 200,
      signal: AbortSignal.timeout(20_000),
    });
    const row = [provider.name, model, listed, "ok", Date.now() - start];
    return { ok: true, models, row: [...row, usage.input, usage.output] };
  } catch (e) {
    const row = [provider.name, model, listed, errorMessage(e)];
    return { ok: false, models, row: [...row, Date.now() - start, "-", "-"] };
  }
}

async function main() {
  const results = await Promise.all(CHECKS.map(check));
  for (const [i, r] of results.slice(0, 2).entries())
    console.log(
      `${CHECKS[i]!.provider.name} models (${r.models.length}): ${r.models.join(", ")}\n`,
    );
  console.log(
    textTable(
      ["provider", "model", "listed", "prompt", "ms", "in", "out"],
      results.map((r) => r.row),
    ),
  );
  process.exitCode = results.every((r) => r.ok) ? 0 : 1;
}

main().catch((e: unknown) => {
  console.error(e);
  process.exitCode = 1;
});
