# Domain

Ubiquitous language for the app. Code uses these names.

| Concept | Meaning |
| --- | --- |
| **Game** | A board game edition on the shelf. Edition matters: rules differ between printings. |
| **Rulebook** (`rulebook_documents`) | A rule text owned by a user: uploaded PDF, pasted text, or publisher link. Private by default. |
| **Chunk** (`rule_chunks`) | A retrievable slice of a rulebook with section/page metadata and an embedding. |
| **House rule** | A short, original rule variant written by a user for a specific game. Public by default, attributed. |
| **Profile** (`profiles`) | A user’s optional public display name; email remains the fallback. Active co-members can see it. |
| **Group** | A recurring table: owner, members, plays. |
| **Play** | One game night entry: group + game + date. |
| **Result** (`play_results`) | One player's placement in a play. |
| **Chat thread / message** | A user's conversation about one game, with citations stored on the message and a one-hour retention window. |

## Invariants

1. **Placements are a permutation.** Within a play, placements are unique positive
   integers starting at 1. Ties are modelled as shared placement (allowed) — never as two
   different numbers for the same rank.
2. **A play has exactly one winner** (placement 1). If ties at the top are allowed, every
   tied player is a winner; the standings count each as a win.
3. **Citations are structured**, not prose: `{ gameId, documentId, section, page, kind:
   'official' | 'house', sourceChunkId?, sourceHouseRuleId? }`. A message may cite both
   kinds; they are never merged. Source ids are optional for legacy citations and are
   resolved only through an owner-or-public server check.
4. **House rules never masquerade as official text.** Any retrieved house rule carries
   `kind: 'house'` to the UI.
5. **Rulebook visibility is explicit.** `private` documents are readable only by their
   owner; `public` only by explicit choice and never for full copyrighted text.
6. **Membership is required** for reading group data, standings and plays.
7. **Standings are derived**, never stored: computed from plays and results so they can be
   recomputed after a correction.

## Derived statistics (MVP)

Wins · win rate (wins / plays) · second places · current streak (consecutive wins,
reset on any non-win). Elo is explicitly out of scope for the MVP.
