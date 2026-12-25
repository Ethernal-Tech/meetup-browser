# Task 01 — Filter logic

**Goal:** The pure functions behind the new filters: places add up, every topic and format stays in
sight, the empty result knows its ways out, and the address keeps old links working.

**Estimate:** 1.5 h. **Branch:** `feat/01-filter-logic`.
**PR title:** `feat(filters): let places add up and keep every choice in sight`.

**Touches:**

- Modify: `src/lib/events/query.ts`, `query.test.ts`, `list.ts`, `list.test.ts`, `labels.ts`
- Modify: `src/components/events/filters.tsx`, `event-browser.tsx`, `event-table.tsx` (only what the
  new types need to keep the build green)
- Modify: `e2e/events.spec.ts` (the two tests that sort by Organizer and by `provider`)

**Interfaces:**

- Consumes: nothing.
- Produces: `Query.where` (array), `menuFacets`, `placeOptions`, `removals`, `dateProblem`,
  `clearedQuery`, `sortWords`, as the index writes them.

Rules:

- `where` and `selected.country` are one filter, "Place": an event passes when any chosen place or
  any chosen country matches. `placeOptions` and the country options are counted as if both were unset.
- `valuesOf(event, "country")` is `[]` for an online event without a country, so it never counts as
  "Not stated". `notStated` matches events without a country that are not online.
- `columns` loses `organizer`. `sorts` is `columns` plus `language`; `sort=organizer` and
  `sort=provider` in an address fall back to `date`. `facets` keeps `city` and `organizer`.
- When `sort` in the address is unknown, `dir` is ignored. `clearedQuery` of a past query sorted by
  date gets `descendingByDefault("date", false)`.
- `facetOptions` for `topic` lists every id of `topics`, for `format` every `eventFormats`, with 0.
- `removals` has one entry for each of: `kind`, `text`, each selected value, each `where`, `when`,
  `from`, `to`; `count` is what `listOf` gives without it.
- `dateProblem`: `to-before-from` when both are set and `to < from`; else `past-dates` when not
  `past` and `to < today`.
- `labelOf("topic", notStated)` is `No topic yet`.
- `sortWords`: date `Soonest first` / `Latest first`; place `Country, then city (A–Z)` /
  `Country, then city (Z–A)`; every other sort `A–Z` / `Z–A`.

## Scenarios

| Id | Kind | Given / When / Then | Proof |
| --- | --- | --- | --- |
| S1 | happy | Given events online, in RS and in DE, when `where` is `online` and country `DE`, then the online and the German ones are listed | test `places add up` (red at Step 2) |
| S2 | happy | Given no event on sales, when topic options are asked, then sales is listed with 0 | test `every topic and format is listed` (red at Step 2) |
| S3 | happy | Given filters that leave nothing, when `removals` runs, then each gives the count without it | test `says what each filter hides` (red at Step 2) |
| S4 | negative | Given `?where=moon&sort=organizer&from=2027-05-02&to=2027-05-01`, when parsed, then `where` is empty, sort is `date`, `dateProblem` is `to-before-from` | test `what is wrong in an address is left out` (red at Step 2) |
| S5 | interaction | Given old links `?city=Niš&organizer=X&sort=organizer&dir=desc` and `?where=online&country=DE`, then city and organizer still filter, the order is soonest first, and the second lists online or German events | test `old addresses still filter` (red at Step 2) |
| S6 | happy | Given an online event without a country, when country options are asked, then it is under no "Not stated" | test `online is not an unknown country` (red at Step 2) |

## Steps

- [ ] **Step 1: Write the failing tests** of the table in `list.test.ts` and `query.test.ts`. Also
  `clearing keeps the order`: `clearedQuery` of a query with `sort: "title"`, `descending: true`,
  `size: 50` and filters keeps those three and drops the rest, and of a past query sorted by date
  is soonest first. Remove Organizer and `provider` from the two tests in `e2e/events.spec.ts`, and
  change the unit tests that sort by `organizer` or `provider`.
- [ ] **Step 2: See them fail.** `npx vitest run src/lib/events`. Expected: the new tests fail.
- [ ] **Step 3: Implement** the rules in `query.ts`, `list.ts`, `labels.ts`.
- [ ] **Step 4: Adapt the components** so that the three place buttons toggle entries of `where`.
- [ ] **Step 5: See everything pass.** `npm test && npm run typecheck && npm run lint && npm run e2e`.
  Expected: all pass.
- [ ] **Step 6: Commit.**

  ```bash
  git add src/lib/events src/components/events e2e/events.spec.ts
  git commit -m "feat(filters): let places add up and keep every choice in sight"
  ```

## Verify

```bash
npm test && npm run typecheck && npm run lint && npm run e2e
```

Expected: all pass; proves S1–S6.

## Done when

- Places add up and every topic and format is listed (S1, S2, S6).
- Empty results can name their way out, and old addresses work (S3, S4, S5).
