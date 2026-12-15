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
