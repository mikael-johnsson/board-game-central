---
name: ui-pass
description: Repeatable UI audit and polish workflow for Board Game Central: precedence, representative states, and 375px checks.
metadata:
  short-description: UI audit recipe and in-memory preview workflow
---

# UI pass

## Precedence

`AGENTS.md` and repo conventions win. `DESIGN.md` is provisional until the planned
redesign. Stock shadcn-svelte geometry and Impeccable usability findings win over purely
stylistic preferences. Never spend a polish slice refactoring primitives for radius,
borders or decorative detail.

Always preserve:

- semantic HTML, labelled controls and table headers;
- visible focus, keyboard reachability, and adequate contrast;
- empty, error, disabled, pending, long-content and permission states;
- no page-level horizontal overflow at 375px.

## Fixture preview

Use the checked-in fixture command instead of rebuilding ad-hoc harnesses:

```bash
PLAYWRIGHT_MODULE=/absolute/path/to/playwright/index.mjs \
  npm run ui:preview -- 375 1280

# Optional when the dev server is already running:
npm run dev -- --host 127.0.0.1
```

- Renders real Svelte components through Vite SSR with in-memory data.
- Writes full-page screenshots to `/tmp/boardgame-ui-preview` by default. The preview
  runs on Vite port 5174; `UI_PREVIEW_OUT` changes the output directory.
- Does not start the app's database or use authenticated data.
- Set `PLAYWRIGHT_MODULE` when Playwright is available outside the repo; otherwise add
  `playwright` as a dev dependency before using this command.
- Representative states live in `scripts/dev/ui-preview-fixtures.mjs`. Extend them when
  a new signature view or risky content type ships.

## Audit recipe

1. **States first** — for each touched view, look at empty, error, pending, long content
   and permission-denied states. Use the fixture command for signed-in views.
2. **Mobile** — capture 375px and check `document.documentElement.scrollWidth === 375`
   in the browser console if interaction is needed. Tables may scroll internally, but
   the page itself must not.
3. **Priority columns** — if a table scrolls sideways, keep the identity column visible
   and label the scroll region.
4. **A11y** — keyboard through the primary path, check labels and headings, confirm the
   focus ring is visible.
5. **Mechanical scan** — run the Impeccable detector when available:
   `impeccable detect --json src/routes src/lib/components`.
6. **Content** — test a long unbroken string and a realistic email/name. Verify wrapping
   and truncation are intentional.

## Reporting

Record what was actually rendered, what was fixture-only, and what was not verified
(live auth, database, AI stream, Vercel preview). Do not claim a visual pass from code
inspection alone.
