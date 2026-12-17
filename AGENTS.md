# AGENTS.md

Board Game Central — SvelteKit 3 + Svelte 5, Supabase, Drizzle. Read `PRODUCT.md` and
`DESIGN.md` before UI work; read `docs/DOMAIN.md` before touching data; read
`docs/skills/scaffold/SKILL.md` before adding a route, action, endpoint or env var.
Read `docs/skills/db-migration/SKILL.md` before touching the database.

## Commands

- `npm run dev` — dev server (:5173)
- `npm run check` — svelte-check; must be green before a commit
- `npm run build` — production build
- `npm run db:generate` / `db:push` / `db:studio` — Drizzle

## Conventions

- **Imports:** `#lib/...` for app code (SvelteKit 3 removed `$lib`). Never `$lib`.
- **Env:** declare every variable in `src/env.ts` (`defineEnvVars`), then import from
  `$app/env/public` (browser-safe) or `$app/env/private` (server-only). Never
  `process.env` inside `src/`, never `$env/*`.
- **Data loading:** `+page.server.ts` / `+layout.server.ts` only. No DB calls from
  components or client code.
- **Mutations:** form actions with `fail(...)`; progressive enhancement first.
- **Streaming/AJAX endpoints:** `+server.ts`.
- **DB:** all access through `src/lib/server/db` (the direct connection bypasses RLS,
  so scope every query by the authenticated user in code). Every new table ships with
  RLS policies in `scripts/db/policies.sql` in the same change.
- **UI:** compose shadcn-svelte primitives from `#lib/components/ui`; add new ones with
  `npx shadcn-svelte@latest add <name>`. Do not hand-roll variants. Read
  `docs/skills/ui-pass/SKILL.md` before UI polish; `DESIGN.md` is provisional, so stock
  primitives and usability beat purely stylistic overrides.
- **AI:** prompts live in `src/lib/ai/prompts/`, never inline strings. Provider access
  goes through one module so mock and real providers are interchangeable.
- **Types:** no `any`; validate external input at the boundary.
- **Commits:** write simple commits, understandable by humans.
- **Branches:** unless anything else is requested, always assume pushing to branch `main`

## Issue workflow

When an issue is implemented and pushed, move the issue to the review column.

## Review before push

Run the review pass described in `docs/skills/code-review/SKILL.md` on the diff before
anything is pushed to GitHub — bugs, leaked secrets, auth/data scoping, dead code,
memory leaks, design-doc violations. Findings, not fixes, unless a fix was requested.

## Guardrails

- Never commit secrets. `.env.example` is the contract.
- Do not publish copyrighted rulebook text publicly; documents are private to their owner.
- Keep `npm run check` green; a red check is not "done".
- One vertical slice per change set; no opportunistic refactors.
- Update `docs/decisions-log.md` when you make a small decision, and write an ADR only
  when the choice is expensive to reverse.

## Definition of done

Feature works locally and in a Vercel preview · `npm run check` green · domain logic
tested · RLS verified for new tables · docs updated · design audit run if UI changed.
