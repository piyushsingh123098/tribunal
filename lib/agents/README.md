# lib/agents

`runTribunal(ticker)` builds the data pack, runs Bull vs Bear over two rounds, asks the Judge for a verdict, checks every claim against the pack and saves the report.

| File           | Purpose                                                                  |
| -------------- | ------------------------------------------------------------------------ |
| `tribunal.ts`  | Orchestrator: rounds, regenerate-once policy, cache, storage, events     |
| `llm.ts`       | `callLLM()`: Groq, then Gemini; zod validation with one repair retry     |
| `providers.ts` | HTTP calls to Groq and Gemini, mapped to the typed errors in `errors.ts` |
| `limiter.ts`   | In-process requests and tokens per minute                                |
| `config.ts`    | Models, limits, temperatures, prompt version                             |
| `schemas.ts`   | zod schemas for openings, rebuttals and the verdict                      |
| `verify.ts`    | Citation, number and banned-word checks (pure functions)                 |
| `prompts/`     | One file per role plus shared rules                                      |

Changing a prompt: bump `PROMPT_VERSION`, run `pnpm eval`, record the effect in `evals/CHANGELOG.md`.
