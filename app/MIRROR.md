# App mirror

This folder mirrors the **Script Builder** Graphed project, whose source of truth is
`https://graphed.code.storage/act_01m6emm99qtsc7szhsmn0tpda3/script-builder.git` (branch `main`).
Deploys run from there, not from here (see HANDOFF.md, decision 10).

- Mirrored from Graphed commit `12fd3ac` on 21 Dec 2026. Every file was checked against its sandbox SHA-256.
- Only files we wrote or changed are mirrored. The rest is the unchanged Graphed `base` scaffold
  (v0.2.0: Dockerfile, docker-compose.yml, tsconfig, .env.example, AGENTS.md, CLAUDE.md, the dashboard
  shell and shadcn/ui components, package-lock.json). Recreate them with
  `graphed init <dir> --no-register` (scaffold base 0.2.0), then copy this folder over it.
- To work on the app, clone the Graphed project in the Graphed sandbox:
  `graphed clone script-builder --account act_01m6emm99qtsc7szhsmn0tpda3` (the remote is named `origin` there).

What's here: research stages 0-4 (`packages/core/src/research/`), the pipeline and lease worker
(`packages/core/src/pipeline.ts`, `packages/jobs/src/worker.ts`), the research CLI
(`packages/jobs/src/research.ts`), the schema (`packages/core/src/migrations/0001_init.ts`), and the
runs list (`packages/dashboard/app/page.tsx`).
