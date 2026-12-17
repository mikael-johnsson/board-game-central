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
- **2026-12-16** — RLS policies ship as a hand-written idempotent SQL script
  (`scripts/db/policies.sql`, `npm run db:policies`): drizzle-kit push handles tables and
  indexes but not policies, and policies are the authorisation boundary.
- **2026-12-16** — `rule_chunks.tsv` is a stored generated column (`to_tsvector('english',
  content)`) with a GIN index, declared in the schema so push keeps it in sync.
- **2026-12-16** — Games are read-only metadata for users in the MVP (RLS: everyone can
  read, nobody writes). User-created games would need an `owner_id` and are deferred.
- **2026-12-16** — `db:push -- --force` is the MVP flow; migrations via `drizzle-kit
  generate` return when the schema stabilises after day 4.
- **2026-12-16** — Ingest and retrieval take an injected `db`/`Embedder` instead of
  importing `$app/env`, so the same code runs in SvelteKit routes and in `tsx` scripts.
- **2026-12-16** — Private rulebooks are uploaded to Storage with the service role
  client after an explicit `locals.user` check; storage failure does not block ingest
  (the extracted text is what matters for retrieval).
- **2026-12-16** — No OCR: image-only PDFs fail loudly rather than silently indexing
  nothing.
- **2026-12-15** — Supabase redirect URLs use wildcards (`http://localhost:5173/**`,
  `https://<prod>/**`): exact `/auth/confirm` entries don't match the `?next=…` query
  param, so Supabase silently redirected dev logins to the prod Site URL.
- **2026-12-15** — `createEmbedder` passes `apiKey` to `createOpenAI({ apiKey })` instead of
  using the module-level provider, which only reads `OPENAI_API_KEY` (not `AI_API_KEY`).
  Eval expectations are English, matching the ingested rulebook editions.
- **2026-12-15** — Rule chat streams from `+server.ts` as SSE (`thread`/`delta`/`done`/
  `error` frames); thread + both messages persist with structured citations. No-source
  questions skip the model and return the fixed honest sentence.
- **2026-12-15** — Chat retrieval defaults to `minSimilarity` 0.15 (was 0.2): a legitimate
  Fia question scored 0.191 against the real embeddings and would have been refused.
- **2026-12-15** — Citation excerpts cap at ~220 characters on a word boundary; full
  rulebook text stays in the prompt and the private documents, never in chat UI payloads.
- **2026-12-15** — House rules are not vector-searched: the game's public rules plus the
  asker's own (max 20) enter the chat prompt whole as `kind: 'house'` sources, labelled
  with the rule title. They are short original text, so search would add cost without
  value; the label keeps them from ever reading as official rules.
- **2026-12-15** — House rules are public by default (schema default) and attributed;
  citations for house rules have `documentId: null`, `page: null`, and the rule title as
  `section`.
- **2026-12-15** — Day 6 is split into three tickets: 6a groups (create/list/invite
  codes), 6b invites-by-email + joining + member management, 6c plays with placements +
  derived standings. Longer tickets deliberately deferred until 6a is green.
- **2026-12-15** — Invite codes are 8 characters from an unambiguous alphabet (no
  I/L/O/0/1) so they can be read aloud at a table; creation retries on collision.
  Group creation inserts the group and the owner membership in one transaction.
- **2026-12-15** — Email invites create a `group_invites` row and, when the email matches
  an account, a pending `group_members` row the invitee accepts on the group page.
  Joining by invite code (typed deliberately) becomes active immediately. Members are
  resolved from `auth.users` via read-only SQL lookup; owners cannot leave their group.
- **2026-12-16** — Group invites send real email through Supabase Auth. Existing accounts use the magic-link template; new accounts use the invite template. A failed send never marks an invite as pending.
- **2026-12-16** — An invitation is visible to its invitee from the Groups list after sign-in, and acceptance is idempotent. Revoking removes the pending membership so a stale link cannot reactivate it.
- **2026-12-16** — Invitation history is owner-only; invitees cannot list other invitations or promote themselves. Owner membership cannot be removed or changed by member actions.
- **2026-12-16** — Play logging uses shared, contiguous placements (`1, 1, 2`) and rejects gaps (`1, 3`) rather than silently rewriting ranks. `is_win` is stored for every placement-1 result. A game date is stored at UTC midnight and a blank score as null.
- **2026-12-16** — Plays and results are written in one transaction with key-share locks on the group and active memberships. Direct queries still enforce active membership because the application DB role bypasses RLS.
- **2026-12-16** — Standings use one chronological sequence per group, ordered by play date (`played_at`), then creation time (`created_at`), then play id, all ascending. A shared placement 1 counts as a win and placement 2 as a second place for each player who shares it. A streak counts consecutive placement-1 results and resets on any other placement; skipped plays and results for players with no results never break it. Win rate is wins divided by that player’s participating plays in the group, not the group’s total plays.
- **2026-12-17** — The play log sorts placements for display rather than relying on result insertion order; persisted domain ordering and standings calculations are unchanged.
- **2026-12-17** — Mobile tables keep their identity column sticky: standings pin Player, and the players-and-placements form pins Playing while remaining columns scroll.
- **2026-12-17** — Design is provisional until the planned redesign. Spelkällaren remains the default token direction, but stock shadcn-svelte geometry and Impeccable usability checks win over stylistic preferences; preserve contrast, keyboard access, focus, semantic structure and responsive behavior.
- **2026-12-17** — UI polish uses an in-memory fixture command (`scripts/dev/ui-preview.mjs`); preview data never touches the database or external services. Authenticated live behavior still needs a separate check.

## Day 7 reconciliation (2026-12-17)

- Promoted the recurring database workflow to `docs/skills/db-migration/SKILL.md`.
- Added ADRs 0005–0008 for the planned design layer, docs policy, AI provider boundary,
  and overnight workflow. The original decision to keep design in shadcn-svelte and
  `DESIGN.md` is now explicitly provisional.
- Superseded the earlier "DESIGN.md wins" line for routine UI work: usability and
  accessibility first, stock shadcn primitives second, provisional style third.
- Kept implementation-level entries (e.g. email templates, invitation lifecycle,
  standings ordering, UI fixture command) in the log; they are not expensive-to-reverse
  architecture decisions.

- **2026-12-17** — A `profiles` table provides optional shared usernames with a case-insensitive unique index; email remains the fallback. RLS allows self-management and read access only to active co-members.

- **2026-12-17** — Rule-chat history has a one-hour window. Loads prune only the viewer’s expired messages and empty threads; prompt context and visible history use the same cutoff.
- **2026-12-17** — Chat cleanup runs opportunistically on page load or a new question. Background jobs are deferred unless database size makes them necessary.

- **2026-12-17** — New chat citations store the source chunk id (official) or house-rule id, plus whether the excerpt was truncated. Existing citations without source ids remain excerpt-only.
- **2026-12-17** — Full citation text is loaded through a server-side, owner-or-public source lookup rather than exposing rulebook text in chat history payloads.
