# Task 02 — Facts of the organizers' pages

**Goal:** The daily job reads the page of each event to come once, keeps what the page says about
itself, and publishes a short description and a clear price in `public/data/details.json`.

**Estimate:** 3.5 h. **Branch:** `feat/details-02-page-facts`.
**PR title:** `feat(details): publish what organizers say of their events`.

**Touches:**

- Create: `scripts/details.ts`, `scripts/details.test.ts`
- Modify: `scripts/fetch-events.ts` (call it after `combine`), `scripts/write-events.ts` (write
  `details.json` and the cache), `scripts/write-events.test.ts`, `src/lib/events/new-event.ts`
  (export the excerpt rule), `.github/workflows/site.yml` (time of the `data` job),
  `docs/sources.md`

**Interfaces:**

- Consumes: `publicGet`, `PublicGet`, `Refused`, `refusedHost`, `Detail`, `MergedEvent.details`
  (task 01); `plainText` of `src/lib/sources/gather.ts`.
- Produces: `public/data/details.json` as in the index, and:

```ts
// src/lib/events/new-event.ts
export function excerpt(value: unknown): string | null;
// scripts/details.ts
export interface PageFacts {
  head: string | null;
  events: { day: string | null; description: string | null; offers: { price: number; currency: string | null }[] | null; aggregate: boolean }[];
}
/** By the address. `url` is where it led; `facts` is null when the page could not be read. */
export type Pages = Record<string, { url: string | null; facts: PageFacts | null; at: number; listed: number }>;
export function factsOf(html: string): PageFacts;
export function detailOf(event: MergedEvent, facts: PageFacts, shared: { address: boolean; day: boolean }): Detail | null;
export function readDetails(events: MergedEvent[], before: Pages, get: PublicGet, now?: () => number):
  Promise<{ details: Record<string, Detail>; pages: Pages; problems: string[] }>;
export function detailsOrNone(events: MergedEvent[], cacheFile: string, get: PublicGet):
  Promise<{ details: Record<string, Detail>; problems: string[] }>;
// scripts/write-events.ts: writeEvents takes `details`; readPages and writePages for `.data/pages.json`
```

**What it must do**

*Facts of a page*

- The body is decoded by the charset of the `content-type` header, else of a `meta` tag in the first
  1024 bytes, else UTF-8. An answer that is not HTML gives no facts.
- The structured data are the `application/ld+json` scripts. Objects whose `@type` (text or list,
  also a full address) is or ends with `Event`, also inside `@graph` and lists, down to a depth of 6,
  at most 20; equal duplicates count once. `day` is the first ten characters of `startDate`. The head
  description is `og:description`, else `description`, by `property=` or `name=`, in any order of
  attributes. Every description goes through `plainText` and `excerpt`; one that throws is none.
- A price is a finite number of 0 or more, or text that matches `^\d{1,7}(\.\d{1,2})?$` after
  trimming. Anything else is unreadable, and then `offers` is `null`. An aggregate gives its low and
  high price and `aggregate: true`; without both it is unreadable unless the one it has is above 0.

*What counts for an event*

- Structured data count only when exactly one object of the page has the day of `startsAt` and no
  other listed event with another title has this address and this day (`shared.day`).
- The head description only when no listed event with another title has this address
  (`shared.address`). The description of the structured data wins over the head's. An event with a
  description from its source gets none here.
- Price: all offers 0 is `free`, all above 0 is `paid`, else none. `amount` and `currency` only for
  `paid`, not of an aggregate, with exactly one distinct amount and a currency of three capital
  letters. An aggregate is never `free`.
- A detail with neither is `null`.

*Reading and remembering*

- Only events to come. An address of a refused host is left out before the queue: it is not
  remembered and does not count.
- A page is read once, again after 30 days, after 7 when it failed; forgotten 30 days after it was
  last listed. At most 600 requested pages and 10 minutes in one run, 8 hosts at a time; what is left
  is one problem line. Problems are one line each, never one per page.
- Before remembered facts are used, `refusedHost` is asked for the address and for the final address:
  a refused one is dropped from the cache and gives no detail.
- The cache is untrusted: an entry of another form or with `at` in the future is dropped, a
  remembered description passes `excerpt` again and offers pass the price rule again.
- `detailsOrNone` reads the cache, calls `readDetails`, writes the cache at once, and catches
  everything: then it returns no details and one problem.
- `fetch-events.ts` calls `detailsOrNone` after `combine`, sets `details: true` on the events that
  have an entry, then writes the files.

*The time limit is the caller's own*

A call of `publicGet` cannot be called off, and it may take longer than 60 s because waiting for
other calls is not counted. So:

- At most 8 calls are started at any time, each with a `catch` of its own.
- When the 10 minutes are over, no more are started, `readDetails` returns what it has without
  waiting for the rest, and `fetch-events.ts` ends the process once its files are written.
- A page cut off this way is not remembered. Every rejection of `get`, `Refused` too, is a failed
  page, tried again after 7 days.
- Of an error only `message` is logged: its `cause` holds what the other side sent.

*The rest*

- `site.yml`: `timeout-minutes` of `data` from 45 to 60, and its comment names the pages.
- `docs/sources.md`: a section "## Pages of organizers": what is read and shown, that it is a short
  excerpt they have not licensed to us (our reading, not legal advice), the accepted risk and date,
  and that an organizer who asks is left out by adding their site to `scripts/refused.ts`. The
  sentence that everything not under "Used" needs permission gets this section as its exception.

## Scenarios

| Id | Kind | Given / When / Then | Proof |
| --- | --- | --- | --- |
| S1 | happy | Given a page with event data of the right day, a description and one offer of 99 EUR, then the detail has both, with amount | test `takes the description and the price of the event` (red at Step 2) |
| S2 | happy | Given `content` before `property`, `name=`, single quotes, entities, `@type` as a list and as a full address, `@graph`, `type='application/ld+json'` among other attributes, then each is read | test `reads the forms that pages use` (red at Step 2) |
| S3 | negative | Given offers 0 and 200, `""`, `null`, `"1.299"`, `"1,299"`, "TBA", a price without currency, an aggregate with only `lowPrice`, then no price is wrong: none, `paid` without amount, or nothing | test `shows no price that is not clear` (red at Step 2) |
| S4 | negative | Given last year's data, two events of one day on one address, two event objects of one day on one page, then nothing of them is taken | test `takes nothing that may be of another event` (red at Step 2) |
| S5 | negative | Given 2 MB of `<script` without an end, JSON nested 10 000 deep, and `<img onerror>` with invisible characters, then it ends within a second and the text is plain | test `reads a hostile page at once, as text` (red at Step 2) |
| S6 | interaction | Given a remembered page, one that failed a day ago, 600 meetup.com addresses before a readable one and one over the limit, then only what is due is asked for and the rest is one problem | test `reads each page when it is due` (red at Step 2) |
| S7 | interaction | Given `readDetails` that throws, when the job writes, then the events and an empty `details.json` are written | test `publishes the events when the details fail` (red at Step 2) |
| S8 | interaction | Given an event whose source has a description, then only the price of its page is added | test `keeps the description of the source` (red at Step 2) |
| S9 | negative | Given a cache of another form, a future `at`, a long remembered text, and a remembered page whose host or final host is now refused, then each is dropped or cut and nothing is asked of a refused one | test `trusts nothing of its cache` (red at Step 2) |
| S10 | negative | Given a `get` that never answers and a clock past the limit, then `readDetails` returns the other facts, has started no more than 8 calls and remembers nothing of the page | test `does not wait for a page past its time` (red at Step 2) |

## Steps

- [ ] **Step 1: Write the failing tests** of S1–S10 in `scripts/details.test.ts` and
  `scripts/write-events.test.ts`, with small HTML strings and a `get` of the test.
- [ ] **Step 2: Run them and see them fail.** `npm test -- details write-events`. Expected: fails.
- [ ] **Step 3: Implement** as above.
- [ ] **Step 4: Run them and see them pass.** `npm test && npm run typecheck && npm run lint`.
  Expected: all pass.
- [ ] **Step 5: Read the real pages once.** In the background, without `GEMINI_API_KEY`:
  `npm run data`. It may take 25 minutes. Then count in `.data/pages.json` the pages read, those with
  a head description and those with event data, and in `public/data/details.json` the entries,
  descriptions and prices. Expected: of the pages read at least 70% have a head description and 25%
  event data; a lower share is explained in the PR body. Put the numbers and five entries compared by
  hand with their pages in the PR body. `git status --short` shows no file of `public/data` or
  `.data`.
- [ ] **Step 6: Commit.**

  ```bash
  git add scripts src/lib/events/new-event.ts .github/workflows/site.yml docs/sources.md
  git commit -m "feat(details): publish what organizers say of their events"
  ```

## Verify

```bash
npm test && npm run typecheck && npm run lint && npm run e2e
```

Expected: exit 0; proves S1–S9. Step 5 is the live check of S1 and S2.

## Done when

- `details.json` is written beside the events and holds only what the rules allow (S1–S9).
