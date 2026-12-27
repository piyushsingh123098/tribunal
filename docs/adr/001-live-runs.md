# ADR 001: Where a live trial runs

- **Date:** 24 December 2026
- **Status:** accepted

## Question

A visitor clicks "Convene the tribunal" and watches the debate as it happens. Where does the report run, and how do its events reach the page?

## Facts

- **Vercel Hobby stops a function at 300 seconds.** That is the default and the maximum. Streamed responses count towards it, and so does work passed to `after()` or `waitUntil()`. The longer limit in beta isn't offered on Hobby. ([duration](https://vercel.com/docs/functions/configuring-functions/duration), [limits](https://vercel.com/docs/functions/limitations), read on 24 December 2026)
- **A report on Groq took 187 to 303 seconds** in the ten eval runs of 22 and 23 December. All ten had one Judge vote. Since v9.2 a doubtful first vote adds two more, so runs get longer. Groq's 8,000 tokens a minute set the pace, not our code.
- Reports on Gemini took 36 to 147 seconds, but Gemini is the fallback and often answers 503.

## Decision

The report runs in a **GitHub Actions job**, and its events go through a table.

1. `POST /api/tribunal/[symbol]` looks for a report that is still good, claims one of the day's runs in the database, and starts the `live-run.yml` workflow. It answers within seconds.
2. The job calls the same `runTribunal()` as every other script. Each event becomes a row in `report_events`.
3. The page reads that table. **Supabase Realtime** only tells it that there is something new. The rows are numbered and always read from the table, so none can be lost or arrive out of order, and a reload or a dropped connection simply reads on from the last number.
4. When the report is saved, `POST /api/tribunal/[symbol]/refresh` calls `revalidatePath` for the stock page and the landing page.

## Why not the others

| Option                                         | Why not                                                                                                                                              |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Stream from a Vercel function (SSE)            | One measured run is already over the limit, before the extra votes. The function would be killed mid-debate, after spending the tokens.              |
| The same, on Gemini only                       | Fits the time, but puts the demo on the less reliable provider, and a visitor's verdict would come from another model than the rest of the site's.   |
| One function per step                          | Each step fits, but the debate loop would have to be split up, and the engine is frozen. A step that waits for Groq's token window can still be long. |
| Vercel Workflows                               | Same split of the engine, and a new dependency.                                                                                                      |

## What it costs

- **A slower start.** GitHub needs time to find a machine and install packages. The page says so while it waits.
- **A GitHub token on Vercel** (`GITHUB_DISPATCH_TOKEN`): fine-grained, this repository only, permission "Actions: read and write". It can start workflows, but can't read secrets or change code.
- **The workflow must be on `main`.** GitHub only starts workflows by API from the default branch, so the button works in production after the merge. Without the token the button says that live trials are closed.
- Actions minutes are free, because the repository is public.

## Who can read what

The publishable key is in every browser. It reads `report_events` and four columns of `live_runs`, which is what following a trial needs, and nothing else. Pages read the reports on the server.

## Protecting the free tier

- At most **3 live runs a day** in total and **2 per visitor**, by Indian date. One database function checks and claims in one step, so two clicks at the same moment can't both take the last run.
- What is left of the day, in total and for the visitor, is shown beside the button (`GET /api/trials-left`). It only informs: the database function decides.
- **One trial at a time.** A second visitor is invited to watch the one in session. Two at once would share Groq's tokens per minute and both crawl.
- Visitors are counted by an HMAC-SHA256 of the IP address and the date, keyed with `VISITOR_HASH_SALT`. The address is never stored, and the hash can't be linked from day to day. Of an IPv6 address only the network (/64) counts, because the rest is the visitor's to change.
- **Retention:** the hashes in `run_quota` are deleted within two days and those in `api_hits` within two hours, by the hourly `forget-visitors` job in the database (pg_cron).
- A visitor may press the button 6 times a minute and make 30 searches by name, since both ask Yahoo Finance. `allow_request` in the database counts them.
- A symbol is looked up on Yahoo Finance before a run is claimed, so a typo doesn't use one up. A run that never reached the models isn't counted.
