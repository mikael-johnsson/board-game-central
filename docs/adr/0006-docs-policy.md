# 0006 — Documentation policy: ADRs only for expensive decisions

Status: Accepted · 2026-12-15

## Context

A one-week MVP accumulates many small choices. Recording all of them as ADRs would produce
ceremony without value, while recording none would lose the reasoning behind architecture.

## Decision

Keep one append-only line per small decision in `docs/decisions-log.md`. Create an ADR in
`docs/adr/` only when the choice is expensive to reverse or explains a boundary that later
work must respect. Docs change in the same commit as the code they describe.

## Consequences

+ Cheap decisions stay cheap to record.
+ Important architectural context survives the MVP.
− Deciding the threshold takes judgement. The default is: schema/auth/AI/design boundaries
  and workflow rules that constrain later slices get ADRs.

## Alternatives

- **ADR for every decision** — heavier than the code.
- **No decision record** — repeated debates and lost context.
