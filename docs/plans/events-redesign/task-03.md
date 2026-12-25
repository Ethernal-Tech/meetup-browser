# Task 03 — Theme and map links

**Goal:** A visitor chooses System, Light or Dark, and a place opens in Google Maps.

**Estimate:** 1.5 h. **Branch:** `feat/03-theme-maps`.
**PR title:** `feat(shell): choose a theme and open places in Google Maps`.

**Touches:**

- Create: `public/theme.js`, `src/components/theme-switch.tsx`, `src/lib/events/maps.ts`,
  `maps.test.ts`, `e2e/theme-and-map.spec.ts`
- Modify: `src/app/layout.tsx`, `src/app/globals.css`, `src/components/shell.tsx`,
  `src/components/events/event-table.tsx` (the Place cell)

**Interfaces:**

- Consumes: the table of task 02.
- Produces: `mapsUrl(event: MergedEvent): string | null`.

- `mapsUrl` is `https://www.google.com/maps/search/?api=1&query=` plus `encodeURIComponent` of the
  venue, city and country name that are there, joined with `, `; `null` without city and country.
- The link opens in a new tab with `rel="noopener noreferrer"`; its accessible name is
  `<place>, open in Google Maps (opens in a new tab)`.
- Theme: `localStorage` key `theme` is `light` or `dark`; anything else, or nothing, is System.
  `data-theme` on `<html>` sets `color-scheme`. The logo follows the same, not the media query alone.
- `public/theme.js` applies the choice before the first paint, loaded from the head as a file of
  our own (`${basePath}/theme.js`). An inline script fails the build (`scripts/policy.mjs`). Reading
  storage may throw (blocked storage): the page then stays on System.
- Load it with a plain `<script src>` in `<head>` of `layout.tsx`, under
  `eslint-disable-next-line @next/next/no-sync-scripts` with the reason; never `next/script`, which
  writes an inline script. Put `suppressHydrationWarning` on `<html>`, because the script sets
  `data-theme` before React starts.
- The header control is a labelled select `Theme` with `System`, `Light`, `Dark`.

## Scenarios

| Id | Kind | Given / When / Then | Proof |
| --- | --- | --- | --- |
| S1 | happy | Given a dark device, when Light is chosen and the page reloaded, then it is light, and the logo too | test `a theme is chosen and kept` (red at Step 2) |
| S2 | happy | Given city Niš in RS, then the link's query is `Ni%C5%A1%2C%20Serbia` | test `a place becomes a map address` (red at Step 2) |
| S3 | negative | Given a city `A&B #1`, then it stays inside `query`; given an online event, then there is no link | test `odd places cannot change the address` (red at Step 2) |
| S4 | negative | Given `theme` is `<script>` in storage, or storage throws, then System applies without errors | test `an odd stored theme is the system one` (red at Step 2) |
| S5 | interaction | Given the security policy of the built page, when it opens, then `theme.js` runs and the console has no violation | test `the theme script is allowed by the policy` (red at Step 2) |

## Steps

- [ ] **Step 1: Write the failing tests** of the table in `maps.test.ts` and
  `e2e/theme-and-map.spec.ts`.
- [ ] **Step 2: See them fail.** `npx vitest run src/lib/events/maps.test.ts` and
  `npx playwright test e2e/theme-and-map.spec.ts`.
- [ ] **Step 3: Implement** `maps.ts` and the Place cell.
- [ ] **Step 4: Implement** the theme script, the switch and the styles.
- [ ] **Step 5: See everything pass.** `npm test && npm run typecheck && npm run lint && npm run e2e`.
- [ ] **Step 6: Commit.**

  ```bash
  git add public/theme.js src e2e
  git commit -m "feat(shell): choose a theme and open places in Google Maps"
  ```

## Verify

```bash
npm test && npm run typecheck && npm run lint && npm run e2e
```

Expected: all pass; proves S1–S5.

## Done when

- The chosen theme survives a reload, under the unchanged policy (S1, S4, S5).
- Every place with a city or country opens the map (S2, S3).
