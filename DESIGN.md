# Design

**Direction: "Spelkällaren"** — warm, analog, paper-and-table. It should feel like a
well-kept rulebook and a wooden table, not like a SaaS dashboard.

## Tokens

Defined in `src/app.css` (`:root`), consumed through Tailwind theme variables.

| Token | Light | Use |
| --- | --- | --- |
| `--background` | paper `oklch(0.962 0.014 85)` | page |
| `--foreground` | ink `oklch(0.245 0.014 60)` | body text |
| `--card` | lighter paper | cards, panels |
| `--primary` | deep green `oklch(0.32 0.045 152)` | primary actions, official/source accents |
| `--accent` | ochre `oklch(0.63 0.09 68)` | eyebrow text, active nav, house-rule badge |
| `--muted-foreground` | warm grey | secondary text |
| `--border` | `oklch(0.855 0.024 82)` | hairlines; 1px, never heavy |
| `--radius` | `0.25rem` | crisp corners; paper is not pill-shaped |

Background carries a 1px dot grid (22px) to suggest paper stock. No gradients, no glow,
no glass.

## Type

- Display: **Fraunces Variable** (serif) — h1–h3, card titles, wordmark.
- Text: **Geist Variable** (sans) — everything else.
- Mono: system mono for metadata (`.font-mono`, small caps, wide tracking).
- Scale: h1 `text-4xl`/`text-5xl` tight leading, h2 `text-3xl`, body `text-sm`–`text-lg`
  depending on context, metadata `text-[0.7rem]` uppercase tracking `0.2em`.

## Rules

- Exactly one accent colour in use per screen. Ochre marks *attention* (active nav,
  eyebrow, house-rule badge); green marks *action* and *official source*.
- Hairline borders and generous whitespace instead of shadows. One shadow level maximum,
  reserved for popovers.
- No card inside a card. No icon tile above every heading. No emoji.
- Focus ring always visible (`--ring`, ochre).
- Empty states are designed, not accidental: a serif line, one sentence of guidance, and
  (when useful) what will appear here later.

## Signature components (only three)

| Component | Shape |
| --- | --- |
| `RuleCitation` | Quoted rule text, hairline left border, source line (`Terraforming Mars · p. 12 · Official`), badge: green "Official" / ochre "House rule" |
| `StandingsTable` | Terse, mono numerals, right-aligned, row hover in muted paper; win rate as a thin bar |
| `PlayLogCard` | Date, game, players with placements; winner first, no medals or confetti |

Everything else is stock shadcn-svelte with our tokens.
