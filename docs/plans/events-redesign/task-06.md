# Task 06 — EU agency feeds

**Goal:** Events of CINEA, EIC, DG Energy and Clean Hydrogen: the feed names them, their pages give
day and place.

**Estimate:** 2 h. **Branch:** `feat/06-eu-feeds`.
**PR title:** `feat(sources): read the events of EU agencies`.

**Touches:**

- Create: `src/lib/sources/eu-agencies.ts`, `eu-agencies.test.ts`
- Modify: `src/lib/sources/catalog.ts`, `scripts/read-sources.ts`, `read-sources.test.ts`,
  `scripts/topics.test.ts`, `docs/sources.md`

**Interfaces:**

- Consumes: `gather`, `plainText`, `placeOf`; `heldUntilSorted` (05); `politeGet`.
- Produces: source id `eu-agencies` "European Commission agencies", CC BY 4.0, in
  `heldUntilSorted`; `feedItems(rss: string): { title, link, summary }[]`;
  `readEuAgencies(items: { title, link, summary, page }[]): Reading`.

- Feeds: `https://cinea.ec.europa.eu/node/4/rss_en`, `https://eic.ec.europa.eu/node/4/rss_en`,
  `https://energy.ec.europa.eu/node/4/rss_en`, `https://www.clean-hydrogen.europa.eu/node/4/rss_en`.
- A link is followed only when it is `https` and its `URL.hostname` ends with `.europa.eu`.
- At most 30 items of a feed are followed; more is a problem line and makes the reading `partial`.
- `pubDate` is never the event's date. The days come only from the value of `When` under
  "Practical information", such as
  `Sunday 7 March 2027, 21:00 - Friday 12 March 2027, 19:00 (CST)`. For
  `energy-poverty.ec.europa.eu` they come from the header line `<range> | <city>, <country>`. A date
  in running text is never used: intros write "from 7 to 12 March", and deadlines stand there.
  Without either element the item is left out with a problem line. Hours are not kept.
- Place: "City, Country" of the page's When/Where or header line when the country is known, else
  none. Images are not used.
- An item whose page gives no sure day is left out with a problem line. A feed or page that cannot
  be read makes the reading `partial`.
- A feed that gives no dated event at all is removed from the list of feeds, and `docs/sources.md`
  says why.

## Scenarios

| Id | Kind | Given / When / Then | Proof |
| --- | --- | --- | --- |
| S1 | happy | Given one saved page of each feed, one whose intro says "from 7 to 12 March 2027" before the `When` line, then the days are 7 to 12 March and the places right | test `reads the day and place of each agency` (red at Step 3) |
| S2 | negative | Given a page with only a publication date, or only an application deadline in the text, then no event | test `no sure day, no event` (red at Step 3) |
| S6 | negative | Given a feed of 5,000 items, then 30 pages are asked for | test `a long feed is cut` (red at Step 3) |
| S3 | negative | Given item links to `http://`, `https://europa.eu.evil.com`, `file:`, then none is fetched | test `only links of the Union are followed` (red at Step 3) |
| S4 | negative | Given one feed fails, then the others are read and the reading is partial | test `one feed down is a partial reading` (red at Step 3) |
| S5 | interaction | Given no AI answer yet, then an event of `eu-agencies` alone is hidden | test `an EU event waits for its topics` in `scripts/topics.test.ts` (red at Step 3) |

## Steps

- [ ] **Step 1: Look at the real HTML.** `curl -sS <item page>` for one item of each feed into the
  scratchpad, one request a second, after reading each host's `robots.txt`. Expected: the element
  that holds the date range is found. Cut small fixtures from it into the test.
- [ ] **Step 2: Write the failing tests** of the table.
- [ ] **Step 3: See them fail.** `npx vitest run src/lib/sources scripts`.
- [ ] **Step 4: Implement** `eu-agencies.ts` and register it. Text is split by markers, not by a
  regular expression that can backtrack.
- [ ] **Step 5: Add the row** to `docs/sources.md`.
- [ ] **Step 6: Read the real feeds.** `npm run sources:check`. Expected: `eu-agencies` with events
  to come and the problems named.
- [ ] **Step 7: See everything pass.** `npm test && npm run typecheck && npm run lint && npm run e2e`.
- [ ] **Step 8: Commit.**

  ```bash
  git add src/lib/sources scripts docs/sources.md
  git commit -m "feat(sources): read the events of EU agencies"
  ```

## Verify

```bash
npm test && npm run typecheck && npm run lint && npm run e2e && npm run sources:check
```

Expected: all pass and `eu-agencies` is read; proves S1–S6.

## Done when

- EU events have their own day, not the publication day (S1, S2).
- Foreign links are not followed, one broken feed does not stop the rest, and nothing unsorted
  shows (S3, S4, S5, S6).
