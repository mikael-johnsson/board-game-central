# 0002 — Supabase for Postgres, Auth and Storage

Status: Accepted · 2026-12-15

## Context

The MVP needs relational data, vector search, user accounts (magic link + Google), and
private file storage for rulebook PDFs. All three must be reachable from a serverless
SvelteKit deployment without operating infrastructure.

## Decision

One Supabase project provides Postgres (with pgvector), Auth and Storage. Access from
SvelteKit goes through `@supabase/ssr` in `hooks.server.ts`; row-level security is the
authorisation boundary.

## Consequences

+ Auth, storage and vectors configured in an afternoon instead of a week.
+ RLS gives a second line of defence behind server-side checks.
+ Free tier covers the MVP and the demo.
− Vendor lock-in on auth and storage; migrating later means rewriting session handling
  and moving files.
− Supabase outages (including maintenance windows) take auth down with it.

Mitigation: `hooks.server.ts` tolerates an unreachable Supabase — the app renders with a
setup banner rather than 500ing, and no data path assumes a session exists.

## Alternatives

- **Neon + Better Auth + S3/R2** — more moving parts, more decisions, no pgvector-included
  story as simple.
- **SQLite/Turso + Lucia** — vector search and RLS would have to be rebuilt by hand.
