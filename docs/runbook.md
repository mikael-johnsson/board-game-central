# Runbook

## First-time setup

1. `npm install`
2. `cp .env.example .env`
3. Supabase → project settings → API: copy URL + anon key into `.env`.
4. Supabase → Connect → **Session pooler** string → `DATABASE_URL`.
5. `npm run db:extensions` then `npm run db:push` then `npm run db:policies` then `npm run db:seed`.
6. Supabase → Authentication → URL configuration: add
   `http://localhost:5173/**` and `https://<prod-domain>/**`. Use wildcards, not exact
   `/auth/confirm` paths: the app appends query params (`?next=…`), and exact entries do
   not match query strings — Supabase then silently falls back to the Site URL and dev
   logins land on prod.
7. `npm run dev`

Email invitations use Supabase Auth’s email templates through the server-only service role key.
Configure the Supabase Auth redirect allow-list with the app origin (wildcards are fine, e.g.
`https://<preview-domain>/**`). Existing accounts receive the magic-link template; new accounts
receive the invite template. If the email service rejects a send, no pending invitation is stored.
Share the group invite code as a fallback.

## Deploy (Vercel)

1. Import the GitHub repo, framework preset SvelteKit (adapter-auto detects Vercel).
2. Add the same env vars as `.env`.
3. Set `PUBLIC_SUPABASE_URL` etc. for Production **and** Preview.
4. Smoke test: sign in → /games → /groups.

## Troubleshooting

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| Amber banner "Supabase is not configured" | env vars missing | fill `.env`, restart dev server |
| `DATABASE_URL is not set` | env missing | add it; `db:push` cannot run without it |
| Sign-in link or Google flow lands on prod instead of dev | exact redirect entry doesn't match `?next=…` query params | add `http://localhost:5173/**` (wildcard) in Supabase URL config |
| Sign-in link lands on `/login?error=link-expired` | redirect URL not allow-listed | add the wildcard in Supabase URL config |
| Everything 500s after a Supabase outage | stale session check | hooks already tolerate this; restart the dev server |
| `module_removed_lib` at build | `$lib` import slipped in | use `#lib/...` |
| `$app/env/*` has no exported member | var not declared | add it to `src/env.ts` |
| `Invalid path specified in request URL` (PGRST125) on sign-in | `PUBLIC_SUPABASE_URL` includes `/rest/v1/` | use the project root URL only |
| Env var changed in Vercel but prod still behaves old | `vercel env add` does not overwrite an existing key silently | `vercel env rm <NAME> production --confirm-name <NAME>`, re-add, then redeploy; verify with `vercel env pull` |

## Migrations

- Schema changes: edit `src/lib/server/db/schema.ts` → `npm run db:generate` → commit the
  SQL → `npm run db:push` (or `db:migrate` once migrations are managed in CI).
- RLS policies are written by hand in the same migration; they are part of the schema.

## Verify play RLS

After applying `npm run db:policies`, verify the play table grants and policies without
leaving fixture rows:

```bash
node --env-file=.env.local scripts/db/verify-plays-rls.mjs
```

Run integration suites against a disposable database or the configured test target:
`BGC_TEST_DATABASE_URL=... npx vitest run src/lib/server/plays.integration.test.ts src/lib/server/plays.rls.integration.test.ts`.
The RLS integration suite skips its assertions when the target has not had policies applied.
