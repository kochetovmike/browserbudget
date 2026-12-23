# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

BrowserBudget (by kochetovmike) is an offline-capable expense tracker (PWA): a static client-side site on free GitHub Pages. No backend, build step, package manager or framework, and it is meant to stay that way. Structure and design follow the sibling repo `../browsertools`.

## Commands

```sh
python -m http.server 8000                        # serve locally (service workers need http, not file://)
node --test                                       # all tests, no install needed
node --test tests/core.test.js                    # one file
node --test --test-name-pattern="clamps"          # one test by name
```

There is no linter. Pushing to `main` runs the tests and deploys (`.github/workflows/static.yml`).

## Architecture

Each page is a folder with an `index.html` (`./` is the Overview) that loads classic scripts in this order; they share one global, `BB`:

1. `src/core.js`: all logic (money, dates, schedules, summaries, file validation, CSV). No DOM or storage access: Node tests load it directly.
2. `src/store.js`: `BB.store`, the localStorage layer.
3. `src/ui.js`: `BB.ui`, formatting, dialogs, toast with undo, the expense form and table shared by pages.
4. `src/files.js` (Settings and Expenses only: budget files, CSV download), `src/pages/<page>.js`, then `src/nav.js` (sidebar) and `src/pwa.js` (service worker, install note).

A page script passes its `render` to `BB.ui.start()`, which posts due recurring payments and re-renders after every data change, including changes from other tabs.

### Rules that are easy to break

- **Writes go through `BB.store.update(fn)`.** It re-reads localStorage before applying `fn`, so open tabs do not overwrite each other. Never mutate `BB.store.get()`.
- **Amounts are integer hundredths** in every currency, dates are `'YYYY-MM-DD'` strings. Parse with `BB.parseAmount`, never `parseFloat`; avoid local-time `Date` arithmetic.
- **Recurring payments become real expenses** (`BB.postDue`). `rule.postedThrough` marks the last processed day, so an expense the user deleted does not come back. Changing or resuming a rule must not add payments to the past.
- **Schedules count from the start date** (`BB.occurrences`), so the 31st does not drift after February. Schedule shapes are documented above `checkSchedule`; a new type also needs `occurrences`, `describe`, `yearlyCost`, `normalize` and the form in `src/pages/recurring.js`.
- **`BB.normalize` is the only gate for stored and opened data**, and drops unknown fields. A new field must be added there and to `defaults()`. For an incompatible format raise `VERSION` in `core.js` and migrate old data.
- **Pages are rendered as HTML strings**: wrap all user text, including ids, in `BB.ui.esc()`.
- **Categories and accounts in use are archived, not deleted**, because expenses refer to them by id.
- **The github.io origin is shared with the author's other sites**: keep the `browserbudget:v1:` localStorage prefix, the `browserbudget` IndexedDB name and the `browserbudget-` cache prefix.

### PWA

- When adding a page, script or asset, add it to `PRECACHE` in `sw.js` (`tests/site.test.js` checks pages and what they link). Bump `VERSION` there with every deployed change.
- All paths stay relative: the site is served from a subfolder. Each page sets its root in `<meta name="base-href">`.
- The manifest has no `id` on purpose: `"./"` would resolve to the origin root and clash with the sibling apps.
- `showSaveFilePicker` exists only in Chromium; `src/files.js` falls back to download and a file input. Keep both paths working.

## Design

- Same look as `../browsertools/style.css` and rigvet.com: neutral greys, red as the only accent, 2 px corners, flat sections separated by thin rules (no boxes, shadows or gradients), light theme via `prefers-color-scheme`.
- Use the custom properties in `:root` of `style.css`; do not hardcode colours. Over-limit warnings use `--warning` with an icon, because red already means "accent".
- Charts are plain HTML/CSS in one hue; the chosen month is accented, the rest is grey.
- Below 720 px, `table.data` rows turn into stacked entries without column headings, so cells must make sense on their own (`.m-only` adds words for that).
