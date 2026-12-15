# 0003 — Drizzle ORM with pgvector for retrieval

Status: Accepted · 2026-12-15

## Context

Retrieval needs a `vector(1536)` column plus an HNSW index, and queries that combine
similarity search with ordinary filters (game, document visibility, chunk kind). The
schema is small but will change daily during the MVP week.

## Decision

Drizzle ORM over `postgres-js`, with pgvector columns and indexes declared in
`src/lib/server/db/schema.ts`. Migrations are generated with `drizzle-kit` and committed.

## Consequences

+ pgvector is a first-class column type; no `Unsupported()` escape hatch.
+ SQL-shaped queries and a typed result — good fit for the retrieval code.
+ Small runtime, works in serverless.
− The author knows Prisma better; Drizzle's API has to be learned during the week.
− No built-in client-side joins/caching niceties; queries are explicit.

## Alternatives

- **Prisma** — better familiarity, but pgvector support is awkward and raw SQL would
  dominate the retrieval layer anyway.
