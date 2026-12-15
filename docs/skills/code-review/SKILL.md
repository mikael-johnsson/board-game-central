---
name: code-review
description: Review a diff, commit or slice in Board Game Central before it is pushed to GitHub — bugs, leaked secrets, auth/data scoping, design-doc violations, dead code, memory leaks and reuse opportunities.
metadata:
  short-description: Pre-push review checklist for this repo
---

# Code Review (Board Game Central)

Run this pass when asked to review a change, slice or branch, or before pushing to
GitHub. **Review the diff, not the intention behind it.** Trust nothing in the commit
message or task description — verify by reading the changed code.

## Scope

1. Branch review: `git diff <base>...HEAD` + `git status --short` (untracked files leak
   too — an accidentally un-ignored `.env.local` shows up there first).
2. Working tree review: `git diff` and `git diff --staged`.
3. For every touched file that is security- or data-bearing (hooks, server loads,
   actions, `src/lib/server/**`, `src/lib/supabase/**`), read the whole file, not just
   the hunk.
4. Confirm hygiene commands are green: `npm run check`, `npm test`, `npm run build`,
   and `git check-ignore -q .env.local && echo ignored`.

## Checklist

### Findings that are usually high severity

1. **Secrets and env.** Real keys, tokens, passwords, connection strings with
   credentials, project refs with secrets, or generated session material in tracked
   files. `.env.example` must contain placeholders only. Nothing secret in comments,
   test fixtures, seed data, or `console.log` output. The service role key is referenced
   only in `src/lib/supabase/admin.ts`.
2. **Auth and data scope.** Every server load and action checks `locals.user` before
   doing work. Every database query is scoped by the authenticated user in the query
   itself — our direct Postgres connection **bypasses RLS**, so a missing `ownerId` /
   `userId` filter is a data leak, not a style issue. No client component imports
   `$app/env/private`, `src/lib/server/**`, or the admin client.
3. **Bugs.** Unawaited promises; null flows from Supabase (`locals.supabase` and
   `locals.user` can both be null); form actions that swallow errors or report success
   on partial failure; ordering/transaction bugs in multi-step writes (ingest, plays +
   results); date/JSON serialization mistakes; chunker/retrieval maths; parameter
   mismatches between caller and action.
4. **Domain invariants.** Check the change against `docs/DOMAIN.md`: placements unique
   per play with a single winner (or explicit ties), citations structured with
   `kind: 'official' | 'house'`, house rules never presented as official text,
   `visibility` defaulting to private, standings derived rather than stored.

### Findings that are usually medium or low severity

5. **Dead code.** Unused imports, exports, CSS, components, files; leftover
   `console.log`/debug code; commented-out code.
6. **Outdated comments.** Comments that contradict the code, describe removed
   behaviour, or merely restate the code. Prefer deleting over rewording.
7. **Memory leaks and unbounded growth.** Listeners, intervals, timeouts or
   subscriptions without cleanup (`$effect` cleanup / `onDestroy`); clients created per
   request instead of memoized; module-level caches or arrays that only grow; large
   payloads kept in component state.
8. **Reuse opportunities.** Copy-pasted blocks (same logic in 2+ places) that should be
   one function or component; duplicated validation; UI patterns that match the
   signature components in `DESIGN.md` (`RuleCitation`, `StandingsTable`,
   `PlayLogCard`) but were rebuilt inline. Only propose extraction with at least two
   concrete call sites — speculative abstraction is not reuse.
9. **Design-doc violations.** Anything in component code that contradicts `DESIGN.md`:
   hard-coded colors (hex/oklch) instead of tokens, gradients, card-inside-card,
   decorative icon tiles, shadows outside popovers, non-token radii, missing visible
   focus ring, fonts other than Fraunces (display) / Geist (text), or hand-rolled
   variants of existing `#lib/components/ui` primitives.
10. **Types and boundaries.** New `any`, unvalidated external input, form fields parsed
    without zod, server errors returned verbatim to the UI when they may leak internals.
11. **Accessibility.** Interactive elements reachable and labelled, `aria-current` on
    nav, alt text, focus visible, color contrast for muted text on paper.
12. **Docs and tests.** Domain logic changed without tests; judgement calls without a
    line in `docs/decisions-log.md` (or an ADR when expensive to reverse); `DESIGN.md` /
    `README` / runbook now stale; AI prompts placed inline instead of
    `src/lib/ai/prompts/`.
13. **Scope creep.** Unrelated refactors, dependency additions without a reason,
    features beyond `docs/mvp-scope.md`.

## Output

Grade every finding on two axes:

- **Severity** — the damage *if* it happens: data leak, security hole, lost user data or
  wrong standings are high; degraded behaviour, maintainability and design drift are
  medium; cosmetics are low.
- **Likelihood** — how likely it is to actually occur in this codebase as it is used:
  code paths that run on every request are high; edge cases behind rare states are low.

Sort findings by severity, most severe first; break ties by likelihood, most likely
first. Never bury a high-severity finding under low-severity noise.

Each finding is one line:

```
[severity high|medium|low · likelihood high|medium|low] file:line — issue — impact if it happens — suggested fix
```

Example:

```
[high · high] src/routes/groups/+page.server.ts:12 — plays query missing userId filter — any signed-in user sees another group's plays — add eq(plays.loggedBy, user.id) or membership check
[medium · low] src/lib/ingest/chunk.ts:88 — section carried across pages resets per document — rare PDFs with per-page headings get wrong citations — carry section across pages
```

Close with:

- Commands run and their results.
- Anything you did **not** verify (runtime behaviour, external services, email delivery).
- A one-line verdict: push / fix first (naming the blocking findings).

No praise padding. If the diff is clean, say so in one line.

## Rules of engagement

- Do not edit code during this pass unless explicitly asked — a review that edits is a
  build pass, not a review.
- Do not invent issues: every finding must cite a line and name the concrete risk.
- If the diff exceeds ~600 lines, review it in file groups and say which groups you
  covered, in order.
- Findings that would block the push go to the top, always.
