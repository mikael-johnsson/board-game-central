# 0005 — Design layer: shadcn-svelte, Impeccable and DESIGN.md

Status: Accepted · 2026-12-15

## Context

The product needs consistent UI, an explicit visual direction, and a way to audit agent-built
interfaces. Hand-rolled variants and ad-hoc design feedback would slow the MVP week.

## Decision

Use shadcn-svelte for primitives, Impeccable for critique/audit/polish, and `DESIGN.md` as the
committed visual contract. Shared tokens live in `src/app.css`. The current direction is
provisional: a full redesign is planned later.

## Consequences

+ Agent-generated UI has a clear source of truth and reusable primitives.
+ Design feedback is repeatable instead of ad-hoc.
− Stylistic rules can conflict with stock primitives. The current precedence is usability
  and accessibility first, then stock geometry, then provisional visual preference.

## Alternatives

- **Hand-rolled components** — more control, more drift.
- **No design direction** — faster for one slice, worse for every later one.
