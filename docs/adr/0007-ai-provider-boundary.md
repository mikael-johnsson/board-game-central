# 0007 — AI SDK as the provider boundary

Status: Accepted · 2026-12-15

## Context

Chat and retrieval need an AI provider, but the key was not available on day one. Embeddings
and chat must still be testable before the provider is chosen, and the provider may change.

## Decision

All provider access goes through `src/lib/ai/` using the AI SDK. Prompts live in
`src/lib/ai/prompts/`. The provider starts as a mock behind the same interface; `AI_PROVIDER`
and `AI_API_KEY` select the real provider later. Never call a provider directly from a route
or component.

## Consequences

+ Mock and real providers are interchangeable in tests and evals.
+ Prompt changes are reviewable in one place.
− Slight indirection at the call site.
− Provider-specific features require an explicit boundary extension.

## Alternatives

- **Direct OpenAI calls** — fastest, but hard to mock and replace.
- **No AI until the key exists** — blocks the retrieval loop.
