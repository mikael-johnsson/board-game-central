# 0008 — Overnight runs: pre-approved slices only

Status: Accepted · 2026-12-15

## Context

Long autonomous runs can make progress without supervision, but they also risk inventing
scope, changing auth, or pushing a slice that cannot meet the definition of done.

## Decision

Overnight work uses 2–3 pre-approved slice specifications. Each run completes one vertical
slice, makes one commit, and leaves a short report in `docs/agent-notes/overnight-YYYYMMDD.md`.
No force pushes, no merges without review, no new data models or auth changes. Stop on a
failing dependency install, migration, DoD, or type check.

## Consequences

+ Progress is predictable and reviewable.
+ Failure has a clear stopping point instead of compounding changes.
− Less initiative on ambiguous work.

## Alternatives

- **Open-ended overnight goals** — more throughput, more risk.
- **No overnight runs** — slower progress.
