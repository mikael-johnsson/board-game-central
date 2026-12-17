# Design

**Status: provisional.** A complete visual redesign is planned. **"Spelkällaren"** — warm,
analog, paper-and-table — is the current default, not a constraint on the next redesign.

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

## Precedence (provisional UI)

For routine changes before the redesign, **ship usable and accessible UI over enforcing
this visual direction**. `AGENTS.md` and the shadcn-svelte primitives are the default;
`DESIGN.md` supplies tokens and intent, not a reason to hand-edit primitives or repeat
polish cycles for stylistic details.

- Preserve semantic HTML, keyboard access, visible focus, contrast, and responsive
  behavior. These are not provisional.
- Use stock shadcn-svelte radius, spacing and state geometry. Override with semantic
  tokens where needed, but do not fight the primitive for a sharper corner or a purely
  decorative border treatment.
- Use the existing primary and accent tokens. A component's standard tint or badge does
  not count as a second accent colour that needs replacing.
- Prefer simple spacing, typography and states. Skip aesthetic rules about shadows,
  icon tiles, serif empty states, and nested-card avoidance unless they fix a real
  readability or interaction problem.
- When a general design skill conflicts with this provisional repo direction, follow
  this document for visual preferences and `AGENTS.md` for workflow and safety. Mention
  any tradeoff; don't expand the task into a redesign.

## Current visual defaults

- Warm paper background, ink text, deep green primary, ochre accent. Use the tokens in
  `src/app.css`; no new hard-coded colours.
- Fraunces for page and card headings, Geist for UI and body copy, mono for metadata
  and numerals. Keep headings legible; don't optimize type for the redesign.
- Hairline borders and generous whitespace are the default. No gradients or decorative
  effects. A conventional control border or primitive shadow is acceptable.
- No emoji as icons. Use the shared primitive and its existing variants.
- Focus ring always visible (`--ring`).
- Empty states should explain what is missing and what to do next. Match the surrounding
  page; a serif line is optional.

## Signature components (only three)

| Component | Shape |
| --- | --- |
| `RuleCitation` | Quoted rule text, hairline left border, source line (`Terraforming Mars · p. 12 · Official`), badge: green "Official" / ochre "House rule" |
| `StandingsTable` | Terse, mono numerals, right-aligned, row hover in muted paper; win rate as a thin bar |
| `PlayLogCard` | Date, game, players with placements; winner first, no medals or confetti |

Everything else is stock shadcn-svelte with our tokens. Signature shapes are provisional:
keep their information and accessibility, not every decorative detail.

## Redesign later

When the redesign starts, replace this direction and its tokens as one intentional
change. Do not carry forward the provisional rules above by default.
