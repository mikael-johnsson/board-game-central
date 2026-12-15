# Retros

Five minutes at the end of each session. Only three questions.

## Day 1 — 2026-12-15

**Repeated instructions** (candidates for skills)
- "How do we add a route / a page action / a streaming endpoint here?" → answered twice
  while scaffolding → promoted to `.codex/skills/scaffold`.

**Time sinks**
- SvelteKit 3 removed `$lib` and `$env/*`; the shadcn-svelte CLI still emits `$lib`.
  Cost ~3 failed builds. Now documented in AGENTS.md + scaffold skill.
- `shadcn-svelte init` needs an explicit preset (`nova`, `vega`, …) and an existing
  tsconfig path alias; it silently waits for confirmation without a TTY.

**Tooling**
- The sandbox could not create `.codex/skills/`, so the scaffold skill lives in
  `docs/skills/scaffold/` and is referenced from AGENTS.md. Move it to `.codex/skills/`
  locally if your setup discovers skills there.

**Scope**
- Nothing added. Vercel deploy deferred until a Vercel account is connected (still
  ticket `[D1] Vercel-deploy`, blocked on credentials, not on code).

## Day 2 — 2026-12-16

**Repeated instructions** (candidates for skills)
- "How do I run SQL against the remote DB / add a table + policies?" → third time →
  `db-migration` skill should exist before day 3's ingest work.

**Time sinks**
- `vercel env add` silently does not overwrite an existing key; `vercel env rm` demands
  confirmation even with `--yes`. Cost one debugging round. Now in runbook; verify env
  changes with `vercel env pull` from now on.
- `db:push` without TTY needs `-- --force`.

**Scope**
- Resisted adding a "create game" flow; games stay read-only seed data for the MVP.
