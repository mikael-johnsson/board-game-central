---
name: db-migration
description: Add or change Board Game Central tables safely with Drizzle, hand-written RLS policies, and the Supabase database.
metadata:
  short-description: Drizzle schema, policies, push and RLS verification
---

# Database migration

## Before touching data

Read `docs/DOMAIN.md`. Direct DB access bypasses RLS, so every query in app code must be
scoped by the authenticated user in the query itself. RLS is the second line of defence,
not a replacement for app checks.

## Workflow

1. **Schema only in one place.** Edit `src/lib/server/db/schema.ts`. Do not edit SQL for
   tables or indexes by hand.
2. **Policies in the same change.** Every new table ships with idempotent policies in
   `scripts/db/policies.sql` before it is pushed. Ownership and membership checks are
   part of the schema, not a follow-up.
3. **Generate SQL** with `npm run db:generate`, then read the generated SQL before
   committing it. Do not commit a migration you have not inspected.
4. **Apply in order**:
   ```bash
   npm run db:extensions   # once per database, before pgvector columns/indexes
   npm run db:push -- --force
   npm run db:policies
   npm run db:seed         # only when demo data changed
   ```
5. **Verify** with the narrowest relevant check. For play data:
   ```bash
   npm run db:verify:plays-rls
   ```
   For new policies, write or run an integration test that proves the positive grant and
   the negative cross-user/cross-group case.
6. **Commit the schema and SQL together** with any code, tests and docs. Never treat a
   schema push as an invisible deployment step.

## Environment and deployment

- `.env.local` is the local contract; `.env.example` is the repo contract. Never commit
  real secrets.
- Use the Supabase **session pooler** URL for `DATABASE_URL`.
- If a Vercel env var changes, `vercel env add` does not overwrite an existing key.
  Remove it explicitly, re-add it, then `vercel env pull` and redeploy.
- Keep scripts that run outside SvelteKit on the pure `createDb(url)` factory. Do not
  import `$app/*` outside `src/routes` or `src/lib` server modules.

## Common traps

- `db:push` without a TTY needs `-- --force`.
- `db.execute({ text, values })` is not Drizzle's API. Prefer the query builder or a
  `sql` object.
- A migration is not done until policies are applied and verified.
