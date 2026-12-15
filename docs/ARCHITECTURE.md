# Architecture

One deployable application. No separate backend service, no queue, no cache layer in the MVP.

```
Browser (Svelte 5 runes, shadcn-svelte)
   │
   ├─ form actions / server loads          (+page.server.ts, +layout.server.ts)
   ├─ streaming endpoints                  (+server.ts, SSE for chat)
   │
   ▼
SvelteKit on Vercel
   ├─ Supabase Postgres + pgvector   ← Drizzle (src/lib/server/db)
   ├─ Supabase Auth                  ← @supabase/ssr in hooks.server.ts
   ├─ Supabase Storage               ← private rulebook PDFs
   └─ AI provider via AI SDK         ← src/lib/ai (mock | real)
```

## Request lifecycle

1. `hooks.server.ts` builds a Supabase server client from cookies and resolves the user.
   If Supabase is unconfigured or unreachable, the request continues with
   `locals.supabaseConfigured = false` — the UI shows a setup notice instead of a 500.
2. Route loads read `locals.user` for authorisation. Protected routes redirect to
   `/login?next=…`.
3. Mutations are form actions; they validate with Zod and return `fail(400, …)`.

## Environment

Declared once in `src/env.ts` (`defineEnvVars` from `@sveltejs/kit/env`) and imported
from `$app/env/public` or `$app/env/private`. This gives a typed, single-source contract
and prevents leaking server values into the client bundle.

| Variable | Scope | Purpose |
| --- | --- | --- |
| `PUBLIC_SUPABASE_URL` | public | Supabase project URL |
| `PUBLIC_SUPABASE_ANON_KEY` | public | Browser auth |
| `SUPABASE_SERVICE_ROLE_KEY` | private | Group invites (admin API) |
| `DATABASE_URL` | private | Drizzle connection (session pooler) |
| `AI_PROVIDER` / `AI_API_KEY` / `AI_CHAT_MODEL` / `AI_EMBEDDING_MODEL` | private | Chat + embeddings; empty ⇒ mock |

## RAG pipeline (target shape)

- **Ingest:** text or PDF → extraction → 800–1000 token chunks with 10–15 % overlap →
  metadata `game_id, document_id, section, page_from, page_to` → embeddings →
  `rule_chunks` (pgvector, HNSW index).
- **Query:** embed question → top 20 by vector distance → top 5 → prompt with `[id]` tags
  → streamed answer.
- **Rules of the road:** answer only from retrieved sources; below a similarity threshold
  say the rulebook doesn't cover it; always cite game + section/page. House rules are
  retrieved separately and labelled — never merged into an official citation.

## Boundaries

- No DB access outside `src/lib/server/**`.
- No provider SDK calls outside `src/lib/ai/**`.
- Prompts are files in `src/lib/ai/prompts/`, versioned with the code.
- Table changes always ship with RLS policies in the same change set.
