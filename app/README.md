# Script Builder

Marketing software running on [Graphed](https://graphed.com): a Postgres
database, cron jobs, and a dashboard, all deployed from `graphed.yaml`.

## Local development

Requires Docker and Node 20.12+.

```bash
docker compose up -d          # local Postgres on :5432
npm install                   # one install for all packages (npm workspaces)
npm run db:migrate            # apply packages/core/src/migrations/*.ts
npm run dev                   # dashboard on http://localhost:3000
npm run research -- --url <product url> --brand <name>   # one research run inline (wrap in `graphed dev run --` for tools + LLM)
npm run job:worker            # claim and run one queued run
```

`graphed init` already wrote a `.env` with the local `DATABASE_URL`. Reset
everything with `npm run db:reset`.

## Deploy

```bash
graphed deploy
```

The first deploy provisions the `primary` database and wires `DATABASE_URL`
into every service/job. Follow progress with `graphed logs --follow`.

## Add capabilities

```bash
graphed skills sync                  # install the registry skills
```

Ask for a skill by its slash command, for example `/graphed:seo`,
`/graphed:google-ads`, or `/graphed:outbound`. The skill's `AGENT.md` is the
runbook and `files/` is the reference source.

## Layout

One npm workspace, three packages:

```
graphed.yaml                # services, jobs, databases — the whole system definition
packages/
  core/                     # @app/core — shared library: env config, Kysely db, domain logic
    src/migrations/         # numbered TS migrations (up/down), run by `npm run db:migrate`
    src/db/                 # getDb() + the single Database type registry
    src/config.ts           # env loading (.env walk-up) + zod-validated config
  jobs/                     # @app/jobs — cron entrypoints, one thin file per job
  dashboard/                # @app/dashboard — Next.js App Router
    app/                    # routes; one folder per capability
    lib/plugins.ts          # nav registry — a skill adds one entry here
```

Domain logic lives in `packages/core` so jobs and dashboard API routes call
the same functions. Job files in `packages/jobs/src/` are thin: read config,
call core, exit.

## The pipeline (Script Builder)

Product URL in, approved concepts and scripts out. Stages, in order:

| # | Stage | What it does |
|---|---|---|
| 0 | `intake` | Reads the product site and writes the product dossier |
| 1 | `competitors` | Finds competitors from Meta ad-library keyword search, page search and the web |
| 2 | `ads` | Mines competitors' Meta (and TikTok) ads; long-runners (30+ days, strong 60+) are transcribed |
| 3 | `organic` | TikTok / YouTube / Instagram outliers (views ÷ the creator's median ≥ 5×), transcribed |
| 4 | `voc` | Reddit, reviews and comments: verbatim quotes, checked against their source |
| 5 | `teardown` | Breaks the winners down into the cross-brand pattern library |
| 6 | `diagnosis` | The Schwartz worksheet: mass desire, awareness, sophistication, mechanism → **checkpoint 1** |
| 7 | `concepts` | About 10 concepts across formats, judged /35 → **checkpoint 2** (pick concepts and lengths) |
| 8 | `scripts` | Beat-level scripts with deterministic checks, three-checklist QA and automatic revision → **checkpoint 3** |
| 9 | `deliver` | Client brief (`/runs/<id>/brief`), Google Doc (Graphed `googledocs` connection), one production handoff per script |

**Modes:** `guided` stops at the three checkpoints; `autopilot` approves them itself (top-scored concepts) and delivers.

**Brands** (`/brands`): each brand's voice, claims it can't make, words it never says, and past winners and losers. Every
run reads this profile. A brand's **schedule** (weekly, every 2 weeks, or monthly) makes the `worker` job queue a run
on its own, in autopilot or guided mode.

**Production handoffs:** each script is matched to a locked Graphed video style (`human-ugc`, `street-interview`,
`fruit-kitchen`, `storybook-clay`, `crochet-cozy`, `retro-rpg`, or `custom` when none fits). The package carries the
brief, the claims allowed, and the approved script, plus a command to paste into Claude Code to build the video.

Knowledge (Schwartz, Alderson, Cashvertising) lives in `knowledge/` and is embedded at build time
(`packages/core/scripts/embed-knowledge.ts`).
