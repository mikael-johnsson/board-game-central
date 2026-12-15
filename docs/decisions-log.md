# Decisions log

Append-only, one line per small decision. Expensive-to-reverse decisions get an ADR in
`docs/adr/`.

- **2026-12-15** — UI language is English; game names stay as published ("Fia med knuff").
- **2026-12-15** — Demo editions: Terraforming Mars base game (FryxGames), classic Swedish
  Monopol, Fia med knuff (Alga). Recorded so citations are unambiguous.
- **2026-12-15** — AI provider undecided; mock provider behind the AI SDK boundary until a
  key exists. Deadline: day 3 (embeddings needed for ingest).
- **2026-12-15** — Design preset: shadcn-svelte `nova`, base colour stone, then overridden
  with Spelkällaren tokens. Preset only sets defaults; `DESIGN.md` wins.
- **2026-12-15** — `#lib` alias everywhere (SvelteKit 3 removed `$lib`); components.json
  aliases updated so `shadcn-svelte add` keeps generating compatible imports.
- **2026-12-15** — Env vars declared in `src/env.ts` with `defineEnvVars`; every var is
  optional so a fresh clone boots with setup notices.
- **2026-12-15** — No `tsc --noEmit` in CI: the SvelteKit-generated tsconfig uses virtual
  paths, so `svelte-check` is the type gate.
- **2026-12-15** — Standings are derived, never stored.
- **2026-12-15** — Repo is public; no secrets, no rulebook text in git.
