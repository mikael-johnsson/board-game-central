---
name: scaffold
description: Add routes, server loads, form actions, streaming endpoints, env vars and UI primitives to Board Game Central using this repo's SvelteKit 3 conventions.
metadata:
  short-description: Repo conventions for SvelteKit 3 + shadcn-svelte
---

# Scaffold (Board Game Central)

SvelteKit 3 removed `$lib` and `$env/*`, and this repo uses a typed env module. Follow
these shapes instead of translating Next.js/SvelteKit 2 habits.

## Adding a page

```
src/routes/<segment>/+page.svelte        markup only
src/routes/<segment>/+page.server.ts     load + actions (DB and auth live here)
```

- Protected page: redirect when `locals.supabaseConfigured && !locals.user` to
  `/login?next=<pathname>`.
- Svelte 5 runes: `let { data, form }: PageProps = $props();`. No `export let`.
- Titles/meta via `<svelte:head>`.

## Adding a mutation

```ts
export const actions: Actions = {
  default: async ({ request, locals }) => {
    const form = await request.formData();
    const parsed = schema.safeParse(Object.fromEntries(form));
    if (!parsed.success) return fail(400, { error: '…' });
    // …
    return { ok: true };
  }
};
```

Plain `<form method="POST">` first; enhance later. Never fetch from a component.

## Adding a streaming endpoint

`+server.ts` exporting `GET`/`POST`; return a `ReadableStream` for SSE (chat). Keep
authorisation checks in the handler, not in the client.

## Adding an env var

1. Declare it in `src/env.ts`:
   `NAME: { public?: true, schema: (v) => v ?? '', description: '…' }`
2. Import from `$app/env/public` (browser-safe) or `$app/env/private` (server-only).
3. Add it to `.env.example` with a comment.
Never `process.env` inside `src/`, never `$env/dynamic/*`.

## Adding a UI primitive

```bash
npx shadcn-svelte@latest add <component>   # writes to src/lib/components/ui/<component>
```

Import from `#lib/components/ui/<component>`. Styling comes from tokens in `src/app.css`;
do not hard-code colours. Read `DESIGN.md` before composing new layouts.

## Database work

- Schema: `src/lib/server/db/schema.ts` → `npm run db:generate` → commit SQL.
- New table ⇒ RLS policies in the same migration.
- Client: `getDb()` from `#lib/server/db` (server-only).

## Before claiming done

`npm run check` must be green, and any new table/route must be mentioned in the ADR or
decisions log if it encodes a judgement call.
