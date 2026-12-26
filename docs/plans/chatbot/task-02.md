# Task 02 — Picked events as a view of the list

**Goal:** The list can show a chosen set of events by their ids, held in the address, and a merged
event is found by any of its ids. The chat (task 03) will fill it; a shared address already works.

**Estimate:** 2 h. **Branch:** `feat/chat-02-picks`.
**PR title:** `feat(table): show picked events as a view of the list`.

**Touches:**

- Modify: `src/lib/events/query.ts`, `query.test.ts`, `list.ts`, `list.test.ts`, `types.ts`,
  `merge.ts`, `merge.test.ts`
- Modify: `src/components/events/use-query.ts`, `event-browser.tsx`, `filters.tsx`
- Create: `e2e/picks.spec.ts`

**Interfaces:**

- Consumes: nothing.
- Produces: `Query.pick: string[]`, `MergedEvent.alsoIds?: string[]`, `idsOf(event)`,
  `viewsLeft(next)`, as the index writes them.

Rules:

- `pick=` in an address: repeated; only values of `[a-z0-9-]{1,60}`; no duplicates; at most 30.
- With `pick` not empty, `listOf` gives the events whose `idsOf` has one of the ids, upcoming and
  past alike, in the order of `sort`; no other filter applies, also not hidden topics or the past
  switch. `facetOptions` and `placeOptions` count as if `pick` were empty.
- `viewsLeft(next)`: when `next` has `kind`, `text`, `selected`, `where`, `when`, `from`, `to` or
  `past` and no `pick` of its own, it also gets `pick: []`. `sort`, `descending`, `page` and `size`
  keep the view. `useQuery`'s `change` applies it, so every control leaves the view.
- `chosenFilters` has one entry for the view (`of: "pick"`, label `AI picks`, next `{ pick: [] }`),
  and only that one while the view is on. `clearedQuery` empties `pick`.
- The chip reads `AI picks (<found>)`. The count line says `picked events` in place of `upcoming` or
  `past`, and "Show past events" is hidden.
- `past.json` is loaded for the view only when an id is not among the upcoming events. What was
  found is listed at once; a failed load is said beside the list, not in its place.
- In the view, the notices about events with no topic, about the region and about wrong days are
  not shown.
- `change` of `useQuery` builds on the latest query, not on that of the render that made it (a
  ref), so that a late answer does not undo what was chosen since.
- `merge` pushes the other event's `id` into `alsoIds`, next to its source into `alsoIn`. Data
  without `alsoIds` still loads: the field is optional and `idsOf` treats it as empty.

## Scenarios

| Id | Kind | Given / When / Then | Proof |
| --- | --- | --- | --- |
| S1 | happy | Given `?pick=rust-evening&pick=old-talk`, when the page opens, then both are listed, the chip says `AI picks (2)`, and removing it shows the whole list | e2e `picked events stand in the list` (red at Step 2) |
| S2 | happy | Given two listings of one event, when merged, then `alsoIds` has the second id and a pick of it finds the event | test `a merged event is found by each id` (red at Step 2) |
| S3 | negative | Given `?pick=../x&pick=<svg>&pick=gone&pick=a&pick=a`, then only well-formed ids stay, once, and unknown ones list nothing | test `picks in an address are checked` (red at Step 2) |
| S4 | interaction | Given picks, when a tab is pressed, then the view is left; when the sort changes, it stays; Back returns to the picks | e2e `a filter leaves the picks` (red at Step 2) |
| S5 | interaction | Given picks and a country filter in one address, then the picks are listed and filter counts are those of the whole list | test `the view sets the other filters aside` (red at Step 2) |
| S6 | negative | Given picks of which none is in the data, then the empty result offers to remove `AI picks` | e2e `picks that are gone` (red at Step 2) |
| S7 | negative | Given `past.json` answering 500 and picks of one upcoming and one gone event, then the upcoming one is listed and the failure is said beside it | e2e `past events fail beside the picks` (red at Step 2) |

## Steps

- [ ] **Step 1: Write the failing tests** of the table in `list.test.ts`, `query.test.ts`,
  `merge.test.ts` and `e2e/picks.spec.ts` (with `serveEvents`). Add the new names with their
  signatures, so that `npm run build` passes: it type-checks the tests too.
- [ ] **Step 2: See them fail.** `npm test; npx playwright test e2e/picks.spec.ts`. Expected: the build
  passes and each new test fails on its own assertion.
- [ ] **Step 3: Implement** `query.ts`, `list.ts`, `types.ts`, `merge.ts`.
- [ ] **Step 4: Implement the view** in `use-query.ts`, `event-browser.tsx`, `filters.tsx`.
- [ ] **Step 5: See everything pass.** `npm test && npm run typecheck && npm run lint && npm run e2e`.
  Expected: all pass.
- [ ] **Step 6: Commit.**

  ```bash
  git add src e2e
  git commit -m "feat(table): show picked events as a view of the list"
  ```

## Verify

```bash
npm test && npm run typecheck && npm run lint && npm run e2e
```

Expected: all pass; proves S1–S7.

## Done when

- An address with `pick=` shows those events, and any filter leaves the view (S1, S4, S5, S6, S7).
- A merged event keeps its other ids, and a hand-made address does no harm (S2, S3).
