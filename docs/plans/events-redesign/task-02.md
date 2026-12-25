# Task 02 — Header filters, panel, cards and states

**Goal:** From 1280 px the filters stand in the column headers; below it one panel holds the same
groups. Cards get shorter and every state has a way out. Read the spec's section "Filters and table".

**Estimate:** 4 h. **Branch:** `feat/02-header-filters`.
**PR title:** `feat(table): move the filters into the column headers`.

**Touches:**

- Create: `src/components/events/filter-groups.ts`, `column-menu.tsx`, `filter-panel.tsx`
- Modify: `src/components/events/filters.tsx`, `filter-menu.tsx`, `event-table.tsx`,
  `event-browser.tsx`, `src/app/globals.css`, `e2e/events.spec.ts`, `e2e/pages.spec.ts`,
  `e2e/support/events.ts`, `README.md`

**Interfaces:**

- Consumes: `menuFacets`, `placeOptions`, `facetOptions`, `removals`, `dateProblem`,
  `clearedQuery`, `sortWords` (01).
- Produces: `filter-groups.ts` says, in order, what each column's menu holds; `ColumnMenu` and
  `FilterPanel` both draw from it.

Groups: When (Upcoming or Past; Today, Next 7 days, Next 30 days; From, To), Event (Language), Type
(sort only), Topics, Format, Place (Online, Serbia & region, Europe, countries), Source (sources,
"Event page on"), Price (only when an event states one).

- Above the table: kind tabs, search, "Serbia & region", "Next 30 days", active chips,
  "Clear all filters". The region note stays when that shortcut is on.
- A header with a filter has an icon button with an accessible name `Filter and sort <column>`;
  an active one differs by shape, not only colour. The header row is sticky. No "Sort by" row at
  1280 px and above.
- Below 1280 px (`xl`, not `lg`): a "Filters" button showing `▾`/`▴`, a panel with the groups
  expanded in place, a sticky bar `Show N events` (closes the panel) and `Clear`, and one sort
  select with the words of `sortWords`. The `.btn` hover fill applies only under `(hover: hover)`.
- Cards: date; place or "Online"; `<type> · <topics>`. Format only when `hybrid`. Source and
  organizer in the grey line. No organizer column; the organizer is in that line at every width.
- No result: the header row stays from 1280 px, and each entry of `removals` is a button
  `Remove <label> (<count> events)`.
- `past-dates`: a button `Show past events`. `to-before-from`: the text `"To" is before "From".`
- The note by the count, while no event has a venue, an hour or a price:
  `Venue, start time and price are on each event's page.`
- Clearing, and removing the last chip, move the focus to the result count (`tabIndex={-1}`).

## Scenarios

| Id | Kind | Given / When / Then | Proof |
| --- | --- | --- | --- |
| S1 | happy | At 1280 x 800, when the page opens, then the first row starts above 400 px and there is no "Sort by" | test `the table starts high` (red at Step 2) |
| S2 | happy | When a topic is chosen in the Topics header, then the list and the address follow | test `filters from a column header` (red at Step 2) |
| S3 | happy | At 390 px, when the panel is used, then every group is there and `Show N events` closes it | test `the panel on a phone` (red at Step 2) |
| S4 | negative | Given filters with no result, when a `Remove` button is pressed, then events come back and the headers were there | test `shows nothing, and says how to get back` (red at Step 2) |
| S5 | negative | Given `from` after `to` in the address, then the text says so | test `a range the wrong way round` (red at Step 2) |
| S6 | interaction | At 1100 px, then the Filters button is there and works | test `filters stay between 1024 and 1279` (red at Step 2) |
| S7 | negative | Given a topic or source value of 200 characters of markup in the address, then it is only text and nothing sticks out | test `an address with odd values does not break the page` (green before, must stay green) |
| S8 | happy | When the page is scrolled down, then the header row is still in sight | test `the header stays while one scrolls` (red at Step 2) |
| S9 | happy | When filters are cleared, then the focus is on the result count | test `clearing moves the focus to the count` (red at Step 2) |
| S10 | negative | Given a To before today, then `Show past events` is offered | test `a To before today offers the past` (red at Step 2) |
| S11 | happy | At 390 px, then a card shows date, place or "Online", and type with topics | test `a card has three lines` (red at Step 2) |
| S12 | happy | From the start page, "AI events in Serbia or nearby in the next month" and "cybersecurity conferences in Germany" take at most four actions, typing counting as one | test `two searches in four actions` (red at Step 2) |

## Steps

- [ ] **Step 1: Write the failing tests** of the table in `e2e/events.spec.ts`, and change the
  existing tests that use the old menus, the past checkbox or the organizer column. In every test
  that uses `tbody tr a`, locate the title link as `tbody tr a:has([data-title])`, because task 03
  adds a second link to the row.
- [ ] **Step 2: See them fail.** `npx playwright test e2e/events.spec.ts`. Expected: the new fail.
- [ ] **Step 3: Implement** `filter-groups.ts`, `column-menu.tsx` (reuse the keyboard, outside-click
  and on-screen behaviour of `FilterMenu`), then `filter-panel.tsx`.
- [ ] **Step 4: Implement** the table, cards and states.
- [ ] **Step 5: Say in `README.md`** where the filters are.
- [ ] **Step 6: See everything pass.** `npm test && npm run typecheck && npm run lint && npm run e2e`.
- [ ] **Step 7: Commit.**

  ```bash
  git add src e2e README.md
  git commit -m "feat(table): move the filters into the column headers"
  ```

## Verify

```bash
npm test && npm run typecheck && npm run lint && npm run e2e
```

Expected: all pass; proves S1–S12. Then run `/core:ux-review` on the local build.

## Done when

- The table starts high and is filtered from its headers (S1, S2, S4).
- Below 1280 px the panel does the same (S3, S6), and odd input is only text (S5, S7).
- Header, focus, past dates, cards and the two searches behave as written (S8–S12).
