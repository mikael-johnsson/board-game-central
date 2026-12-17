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

## Day 2 — 2026-12-16

**Repeated instructions** (candidates for skills)
- "How do I run SQL against the remote DB / add a table + policies?" → third time →
  `db-migration` skill should exist before day 3's ingest work.

**Time sinks**
- `vercel env add` silently does not overwrite an existing key; `vercel env rm` demands
  confirmation even with `--yes`. Cost one debugging round. Now in runbook; verify env
  changes with `vercel env pull` from now on.
- `db:push` without TTY needs `-- --force`.

**Scope**
- Resisted adding a "create game" flow; games stay read-only seed data for the MVP.

## Day 3 — 2026-12-16

**Repeated instructions**
- "How do I run a script against the DB without SvelteKit?" → solved structurally by
  splitting `createDb(url)` (pure) from `getDb()` (`$app/env`). Keep scripts on the pure
  factory; never import `$app/*` outside `src/routes`/`src/lib` server modules.

**Time sinks**
- Chunker test failed because test paragraphs were ~105 tokens at a 100-token budget,
  which routed every piece through the oversized-paragraph branch. Lesson: fixtures must
  match realistic sizes, or the test exercises the wrong path.
- `db.execute({ text, values })` is not drizzle's API (it wants a `SQL` object); the
  query builder is simpler for eval too.

**Known limitations**
- Scanned PDFs (images) produce no text → ingest fails with a clear message. OCR is out
  of scope for the MVP.
- Mock embeddings are lexical, so chat answers will look weak until `AI_PROVIDER` +
  key are set. Eval hit-rate is only meaningful with the real provider.

**Scope**
- Nothing added. No chat work leaked into day 3.

## Day 3 (cont.) — code-review skill

**Repeated instructions**
- Review requests kept circling the same ground (secrets, RLS scoping, dead code) →
  promoted to `docs/skills/code-review/SKILL.md` and referenced from `AGENTS.md`.

## Day 7 — 2026-12-17 (issues 26, 27 and docs)

**Repeated instructions** (now promoted)
- Database change requests kept repeating the same risks and commands → promoted to
  `docs/skills/db-migration/SKILL.md`.
- Review requests kept returning to the same diff hygiene and auth/data scoping checks →
  already covered by `docs/skills/code-review/SKILL.md`.
- UI polish needed the same state/viewport checks and a fixture workflow → covered by
  `docs/skills/ui-pass/SKILL.md`.

**Time sinks**
- Visual audits were rebuilt ad hoc before the checked-in fixture command existed.
- Design precedence had to be inferred between `DESIGN.md`, stock shadcn primitives and
  Impeccable. Now explicit: usability/accessibility first, stock primitives second,
  provisional style third.

**Decisions log review**
- Added the missing ADRs 0005–0008 for design layer, docs policy, AI provider boundary,
  and overnight workflow.
- The earlier "DESIGN.md wins" line is superseded for routine UI work by the provisional
  precedence in `DESIGN.md` and `docs/skills/ui-pass/SKILL.md`.

**Scope**
- No product features added. This was a docs/process slice.
