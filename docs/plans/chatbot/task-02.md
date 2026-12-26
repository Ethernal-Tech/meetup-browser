# Task 02 — Picked events as a view of the list

**Goal:** The list can show a chosen set of events by their ids, held in the address, and a merged
event is found by any of its ids. The chat (task 03) will fill it; a shared address already works.

**Estimate:** 2 h. **Branch:** `feat/chat-02-picks`.
**PR title:** `feat(table): show picked events as a view of the list`.

**Touches:**

- Modify: `src/lib/events/query.ts`, `query.test.ts`, `list.ts`, `list.test.ts`, `types.ts`,
  `merge.ts`, `merge.test.ts`
- Modify: `src/components/events/use-query.ts`, `event-browser.tsx`, `filters.tsx`,
  `event-table.tsx` (only its hidden caption)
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
  not shown, `filters.tsx` leaves out its own `Past events` chip, and the hidden caption of the table
  says `Picked events`.
- A `change` that leaves the view pushes an entry into the history, also when its control asked to
  replace, so that Back returns to the picks.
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
| S8 (round 0) | negative | Given 31 distinct picks among duplicates, ids of 60 and 61 characters, and ids with capitals or a line break, when parsed, then duplicates go before the cap, 30 stay, 60 passes, the rest are dropped, and `toSearch` gives back the same `pick` | test `picks are bounded and round trip` in `query.test.ts` |
| S9 (round 0) | negative | Given an address whose only picks are malformed (`?pick=../x`), when opened, then there is no view: the whole list, no chip, `past.json` not asked for | e2e `malformed picks alone show the whole list` |
| S10 (round 0) | interaction | Given picks, then `viewsLeft` adds `pick: []` for each of `kind`, `text`, `selected`, `where`, `when`, `from`, `to`, `past` (also when the value is `null` or empty), adds nothing for `sort`, `descending`, `page`, `size`, and keeps a `pick` that `next` has | test `only a filter leaves the views` in `query.test.ts` |
| S11 (round 0) | boundary | Given picks of both the own id and a merged id of one event, then it is listed once and the chip says `AI picks (1)` | test `two ids of one event list it once` in `list.test.ts` |
| S12 (round 0) | boundary | Given three listings of one event and one event alone, when merged, then `alsoIds` holds both other ids, the lone event needs none and is found by its own id; the whole-object test `the source that counts first gives the values, the others fill what it left out` expects `alsoIds` | tests `every merged id is kept` and that one, in `merge.test.ts` |
| S13 (round 0) | interaction | Given picks of an event with `topics: []`, a past one and an upcoming one, with `past` off, then all three are listed in the order of `sort`, both ways | test `picks pass hidden topics and the past switch` in `list.test.ts` |
| S14 (round 0) | boundary | Given picks that are all upcoming, when opened, then `past.json` is never requested | e2e `upcoming picks do not load the past` |
| S15 (round 0) | boundary | Given picks of past events only and a `past.json` that is slow, then loading is said, not an empty result offering to remove `AI picks`; then they are listed | e2e `past picks while they load` |
| S16 (round 0) | negative | Given picks of past events only and `past.json` answering 500, then the failure and `Try again` are shown, without `Show upcoming events`; a retry that succeeds lists them | e2e `past picks are tried again` |
| S17 (round 0) | interaction | Given `?past=1` with picks of one upcoming and one past event and `past.json` answering 500, then the upcoming one is listed at once, the only chip is `AI picks`, and `Show past events` / `Show upcoming events` are absent from the count line | e2e `picks in an old past address` |
| S18 (round 0) | interaction | Given picks with `topic=ai`, `where=region` and a `to` that is over (and `from` after `to`), then no notice about topics, region or days, and no `Show past events` button | e2e `the view shows no filter notices` |
| S19 (round 0) | interaction | Given a view with a past event, then the table's caption says `Picked events`, not `Events to come` | e2e `the caption of picked events` |
| S20 (round 0) | interaction | Given `?pick=rust-evening&text=x`, when the search is typed in and Back pressed, then the picks address is back | e2e `back after typing in the view` |
| S21 (round 0) | interaction | Given picks and `country=DE` in one address, when the chip `AI picks` is removed, then the country chip appears and the list is narrowed by it | e2e `leaving the view brings the filters back` |
| S22 (round 0) | negative | Given `?pick=gone&text=zzz`, then the empty result does not name the search, which does not apply, and offers to remove `AI picks` | e2e `picks that are gone` (add the search) |
| S23 (round 0) | interaction | Given picks, a tab pressed, then Back, when the sort changes, then the address keeps the picks (the ref of `change` follows `popstate`) | e2e `a change after back keeps the picks` |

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
