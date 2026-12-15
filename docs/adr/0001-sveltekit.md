# 0001 — SvelteKit as the only application layer

Status: Accepted · 2026-12-15

## Context

The MVP is built in seven days by one person working with an AI agent. The stack choice
is therefore mostly a question of leverage: how much correct code can be produced per
hour, and how much of it survives review.

Next.js has the denser ecosystem for AI-built apps (shadcn/ui examples, RSC patterns, most
AI SDK documentation). SvelteKit is what the author already knows well and enjoys.

## Decision

SvelteKit 3 + Svelte 5 (runes) + TypeScript, with Tailwind v4 and shadcn-svelte. One
application handles pages, form actions and streaming endpoints; there is no separate
backend.

## Consequences

+ The author moves faster in code they can read and repair without help.
+ Small surface area: one deployable, one language, no client/server boundary confusion.
− Less copy-paste-ready example material than React; the agent has to translate patterns.
− shadcn-svelte lags shadcn/ui slightly and still emits `$lib` imports that SvelteKit 3
  removed.

Mitigation: a `scaffold` skill records this repo's conventions (routing, server loads,
form actions, streaming, env, UI primitives) so the agent stops improvising them. See
`docs/decisions-log.md` for the `#lib` alias decision.

## Alternatives

- **Next.js 15** — better agent leverage, worse author familiarity. Rejected.
- **Remix/React Router** — no advantage over either for this scope.
