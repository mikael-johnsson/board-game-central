# MVP scope

Living document. Anything not listed under "In" is out — including good ideas.

## In

- Email magic-link + Google sign-in.
- Games: seeded Terraforming Mars (FryxGames base), classic Swedish Monopol, Fia med
  knuff (Alga); list + game page.
- Rulebook ingest: paste text, upload PDF; chunking; embeddings; chunk debug view.
- Chat per game: retrieval, streaming, citations, honest "not in the rulebook".
- House rules: create/list per game; surfaced in chat as a labelled source.
- Groups: multiple per user, invite by email, plays with placements, standings
  (wins, win %, second places, streak).
- Eval set of ~20 rule questions with a script.

## Out

- Public rulebook library, BGG sync, notifications, real-time, payments, Elo, i18n,
  native apps, reranking, social feed, comments/votes beyond a simple count.

## Cut order when a day slips

1. Reranking
2. PDF upload (paste-only)
3. Streak / second places
4. House-rule retrieval in chat (keep manual list)

Day 7 is release, never buffer.

## Day map

| Day | Slice |
| --- | --- |
| 1 | Scaffold, auth, shell, docs |
| 2 | Domain schema, RLS, seed, shelf |
| 3 | Ingest + eval |
| 4 | Chat with citations |
| 5 | House rules |
| 6 | Groups, plays, standings |
| 7 | Polish, deploy, retro |
