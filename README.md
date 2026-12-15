# Board Game Central

Ask the rulebook. Then settle who actually won.

A small web app for two things board game groups actually need:

1. **Rules, answered from the source.** Upload your own rulebook, ask a question at the
   table, and get an answer that quotes the section it used. House rules written by
   other players show up as a separate, clearly labelled source.
2. **Standings that maintain themselves.** Log a game night in a group and get wins, win
   rate, second places and streaks per player.

> MVP in progress — built in 7 days. **Live:** https://boardgame-central.vercel.app Scope and plan live in
> [`docs/planning/`](docs/planning/2026-12-15-spanmote.md).

## Stack

| Layer | Choice |
| --- | --- |
| App | SvelteKit 3 + Svelte 5 (runes) + TypeScript |
| UI | Tailwind v4 + shadcn-svelte (`#lib/components/ui`) |
| Data | Supabase Postgres + pgvector, Drizzle ORM |
| Auth | Supabase Auth (magic link + Google) |
| Files | Supabase Storage (private rulebook PDFs) |
| AI | Vercel AI SDK behind a provider abstraction; mock provider until a key is set |
| Hosting | Vercel |

## Getting started

```bash
npm install
cp .env.example .env      # fill in what you have; everything is optional in dev
npm run dev
```

The app runs without Supabase configured — it shows setup notices instead of failing.
Without `DATABASE_URL` the database layer is inert.

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server on :5173 |
| `npm run check` | `svelte-check` (types + a11y) |
| `npm run typecheck` | Alias for `check` |
| `npm run build` | Production build |
| `npm run db:generate` | Generate SQL from the Drizzle schema |
| `npm run db:push` | Push schema to the database |
| `npm run db:studio` | Drizzle Studio |
| `npm run db:extensions` | Enable pgvector (run once, before `db:push`) |
| `npm run db:policies` | Apply RLS policies (idempotent) |
| `npm run db:seed` | Upsert the three demo games |
| `npm test` | Vitest unit tests (chunker etc.) |
| `npm run eval` | Retrieval eval over `evals/rules.jsonl` |
| `npm run eval:pipeline` | Ingest→retrieve smoke test with synthetic text |

## Environment

See [`.env.example`](.env.example). Variables are declared once in
[`src/env.ts`](src/env.ts) using SvelteKit 3's `defineEnvVars`, then imported from
`$app/env/public` (browser-safe) or `$app/env/private` (server-only).

## Layout

```
src/
  env.ts                  typed environment variables (single source of truth)
  hooks.server.ts         Supabase client + user on every request
  routes/
    +layout.svelte        app shell (nav, setup banner, footer)
    +page.svelte          landing page
    games/                the shelf
    groups/               the table (auth required)
    login/                magic-link sign in
    auth/confirm/         OAuth/OTP callback
  lib/
    components/ui/        shadcn-svelte components (owned, editable)
    supabase/             browser client
    server/db/            Drizzle schema + client
```

## Docs

- [`AGENTS.md`](AGENTS.md) — working agreement for AI agents in this repo
- [`PRODUCT.md`](PRODUCT.md) — who this is for and what it must do
- [`DESIGN.md`](DESIGN.md) — visual system and component rules
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — containers, flows, boundaries
- [`docs/DOMAIN.md`](docs/DOMAIN.md) — entities and invariants
- [`docs/adr/`](docs/adr) — decisions that are expensive to reverse
- [`docs/decisions-log.md`](docs/decisions-log.md) — small decisions, one line each
- [`docs/skills/scaffold/SKILL.md`](docs/skills/scaffold/SKILL.md) — repo conventions for agents
- [`docs/skills/code-review/SKILL.md`](docs/skills/code-review/SKILL.md) — pre-push review checklist
  (copy `docs/skills/*` to `.codex/skills/` if your agent loads skills from there)
