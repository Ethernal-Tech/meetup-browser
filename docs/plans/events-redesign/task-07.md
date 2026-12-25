# Task 07 — Our list for Serbia

**Goal:** A hand-checked file of local events is a source like the others, filled with the upcoming
ones that can be confirmed, which the owner checks before the merge.

**Estimate:** 1.5 h. **Branch:** `feat/07-local-list`.
**PR title:** `feat(sources): add our own list of local events`.

**Touches:**

- Create: `data/local-events.json`, `src/lib/sources/local.ts`, `local.test.ts`
- Modify: `src/lib/sources/catalog.ts`, `scripts/read-sources.ts`, `read-sources.test.ts`,
  `docs/sources.md`, `README.md`, `scripts/combine.ts`, `combine.test.ts`, `topics.test.ts`,
  `src/app/page.tsx`

**Interfaces:**

- Consumes: `gather`, `keysOf`; `topics` and the `withTopics` rule on domain topics (04).
- Produces: source id `local` "Our own list", first of `sourceIds`, licence `null`, `url`
  `https://github.com/Ethernal-Tech/meetup-browser/blob/main/data/local-events.json`, not in
  `heldUntilSorted`; `readLocal(json: string): Reading`.

- An entry shows at once. A later AI answer of no topic hides it (owner's choice). Domain topics
  written in the file show only once the AI names them.
- `combine.ts`: for `local` the file is the truth, with no half rule and no kept old entries. The
  guard "No source could be read" counts every source except `local`.
- `page.tsx` leaves `local` out of the thanks.

- The file is a list of `{ title, kind, startsAt, endsAt?, city?, country?, venue?, format?,
  organizer?, topics?, url }`. An unknown field is a problem (`newEvent` names it).
- `read-sources.ts` reads the file from the repository, without the network. An empty list is no
  failure for `local`, and only for it.
- An entry holds facts and the link of the organizer's own page. Nothing is taken from a source
  that `docs/sources.md` refuses or lists as "Only with permission".

## Scenarios

| Id | Kind | Given / When / Then | Proof |
| --- | --- | --- | --- |
| S1 | happy | Given an entry in Novi Sad with a venue, then it is listed with them | test `reads an entry of our list` (red at Step 2) |
| S2 | negative | Given `[]`, then the refresh does not fail and keeps no old entry | test `our list may be empty` (red at Step 2) |
| S3 | negative | Given a misspelt field, a `javascript:` link, a missing day, then each is a named problem and the rest are read | test `a wrong entry costs only itself` (red at Step 2) |
| S4 | interaction | Given the same event in our list and in another source, then ours is the link that shows | test `our own word counts first` (red at Step 2) |
| S5 | happy | Given the real file, then every entry is read without a problem | test `the list in the repository is right` (red at Step 2) |
| S6 | negative | Given every network source fails and `local` has entries, then `combine` throws | test `our list alone is not a refresh` in `combine.test.ts` (red at Step 2) |
| S7 | interaction | Given an AI answer of no topic for an entry, then it is not listed; with no answer, it is | test `the AI may hide an entry of our list` in `topics.test.ts` (green before, must stay green) |

## Steps

- [ ] **Step 1: Write the failing tests** of the table.
- [ ] **Step 2: See them fail.** `npx vitest run src/lib/sources scripts`.
- [ ] **Step 3: Implement** the reader, register it, and start the file with `[]`.
- [ ] **Step 4: Gather the entries.** The main session, not the implementer: search for upcoming
  events in Serbia on the site's topics and confirm each on its organizer's page. Candidates to
  confirm: GITEX AI Belgrade, TRENDOVI. No least number.
- [ ] **Step 5: Give the owner the entries** with their links, and wait for the answer. Expected:
  the owner keeps, corrects or drops each.
- [ ] **Step 6: Describe the list** in `docs/sources.md` and how to add an entry in `README.md`.
- [ ] **Step 7: See everything pass.** `npm test && npm run typecheck && npm run lint && npm run e2e && npm run sources:check`.
- [ ] **Step 8: Commit.**

  ```bash
  git add data src scripts docs/sources.md README.md
  git commit -m "feat(sources): add our own list of local events"
  ```

## Verify

```bash
npm test && npm run typecheck && npm run lint && npm run e2e && npm run sources:check
```

Expected: all pass, `local` listed with as many events as the file holds; proves S1–S7.

## Done when

- The list is a source, may be empty, wins over others and never carries a refresh alone (S1, S2,
  S4, S6, S7).
- Every entry is correct in form and checked by the owner (S3, S5).
