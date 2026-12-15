# 0004 — Citation-first answers, and no public rulebook library

Status: Accepted · 2026-12-15

## Context

Two constraints collide. Rulebooks are copyrighted; publishing full texts (or retyped
versions) is infringement, and BoardGameGeek explicitly forbids hosting them. At the same
time, the product's value depends on answers that can be trusted at the table — an LLM
that paraphrases from memory is worse than useless when a game hinges on one sentence.

## Decision

1. Rulebooks are uploaded by the user and are **private to that user** (Storage + RLS).
   We link to publisher PDFs rather than hosting them.
2. Every answer must carry structured citations (`game`, `section`, `page`,
   `kind: official | house`). Retrieval below a similarity threshold produces an honest
   "that isn't in the rulebook I have" instead of an answer.
3. House rules are user-written original text and are public by default, but always
   labelled as house rules and never merged into an official citation.

## Consequences

+ Legally defensible at launch: we host user-owned documents, not published rulebooks.
+ Trust: the user can check the source in seconds.
+ A clear product differentiator versus generic rules chatbots.
− Onboarding is heavier: a new user must supply a rulebook before the chat is useful.
− "Not in the rulebook" is a worse demo than a confident wrong answer. Accepted.

## Alternatives

- **Public scraped library** — best demo, unacceptable legal risk. Rejected.
- **Model-memory answers without retrieval** — cheapest to build, fails the trust test.
