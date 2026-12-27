# Task 01 — Textbooks, read slowly, into `books.json`

**Goal:** The Open Textbook Library is read at the pace its `robots.txt` asks, a part each day, and
the English books on our topics are published in `public/data/books.json`.

**Estimate:** 1.5 h. **Branch:** `feat/library-01-textbooks`.
**PR title:** `feat(library): read the open textbooks, a part each day`.

**Touches:**

- Create: `src/lib/books/types.ts`, `scripts/books/rules.ts`, `scripts/books/rules.test.ts`,
  `scripts/books/otl.ts`, `scripts/books/otl.test.ts`, `scripts/books/store.ts`,
  `scripts/books/store.test.ts`, `scripts/read-books.ts`, `.github/workflows/books.yml`,
  `scripts/books/workflow.test.ts`, `data/library-excluded.json` (`[]`)
- Modify: `scripts/get.ts` (a pause can be given), `scripts/get.test.ts`, `scripts/details.ts`
  (export `cleaned`), `scripts/fetch-events.ts` (write `books.json`), `.github/workflows/site.yml`
  (the `data` job restores `.books`), `package.json` (script `books`), `.gitignore` (`.books/`),
  `docs/sources.md`

**Interfaces:**

- Consumes: `TopicId` and `topicGroups` of `src/lib/events/topics.ts`; `refusedHost` of
  `scripts/refused.ts`; `politeGet` and `Get` of `scripts/get.ts`; `plainText` of
  `src/lib/sources/gather.ts`.
- Produces: the types, `topicsOfBook`, `keptLink`, `licenceName`, `bookId`, `allBooks`, `.books/`
  and `books.json`, as the index's Shared interfaces give them; and in `store.ts`
  `writeBooks(folder: string, excludedFile: string, target: string, now: Date): Promise<string[]>`,
  which never throws and returns the problems.

## Rules the code must hold

**Links** (`keptLink`): `https` or `http` only, no user name or password, at most 2,000 characters;
not `archive.org` or a host under it (so also `web.archive.org`); not a `refusedHost`.

**Licence** (`licenceName`): `Attribution` → `CC BY`, `Attribution-ShareAlike` → `CC BY-SA`,
`Attribution-NonCommercial` → `CC BY-NC`, `Attribution-NonCommercial-ShareAlike` → `CC BY-NC-SA`,
`Attribution-NoDerivs` → `CC BY-ND`, `Attribution-NonCommercial-NoDerivs` → `CC BY-NC-ND`,
`No Rights Reserved` → `CC0`, `Free Documentation License (GNU)` → `GNU FDL`; anything else `null`.

**Topics** (`topicsOfBook`). Words match whole words, case aside; a subject matches when its name
holds the word. The result has each topic once, in the order of `topics`.

| A subject holds | Topic |
| --- | --- |
| computer science, programming, databases, information systems, software | software |
| artificial intelligence, machine learning, data science | ai |
| marketing | marketing |
| entrepreneurship | startups |
| management, leadership | leadership |
| blockchain | blockchain |
| cloud computing, containers, devops | cloud |
| security, cryptography, only beside a subject that gives software | security |
| robotics | robotics |

| The title holds | Topic |
| --- | --- |
| artificial intelligence, machine learning, deep learning, data science, neural network(s), data mining | ai |
| AI-assisted, copilot | ai-coding |
| blockchain, bitcoin, ethereum, smart contract(s) | blockchain |
| cybersecurity, cyber security, information security, network security, computer security, cryptography | security |
| cloud computing, devops, kubernetes, docker | cloud |
| user experience, user interface(s), web design, interaction design, product design | design |
| robot(s), robotics | robotics |
| programming, software, algorithm(s), database(s), operating system(s) | software |
| marketing | marketing |
| sales, selling, negotiation | sales |
| entrepreneur(s), entrepreneurship, startup(s) | startups |
| leadership, organizational behavior, principles of management | leadership |
| professional networking | networking |

The topics of the domain group are added only when a topic of the technology group is already there.

| The title or a subject holds | Topic |
| --- | --- |
| fintech, financial technology | fintech |
| health, medical, bioinformatics | health |
| renewable energy, green energy, solar, wind power | energy |
| climate, sustainability, environmental | climate |
| manufacturing, industrial | industry |
| compliance, regulation, privacy law, data protection | compliance |
| supply chain, logistics | supply-chain |
| digital identity, e-government | identity |

**One page** of the library (`otlBooks(body: Buffer)` in `otl.ts`, which returns
`{ books: Book[]; pages: number }` and throws when the file has another shape): a book is taken when
`language` is `eng`, it has a title and an id, `topicsOfBook` gives a topic and a kept link is left.
Title and description go through `cleaned(plainText(value))`, which decodes entities first (the
description so becomes an excerpt). Authors are the
contributors with `contribution` `Author`, as `first middle last`, at most 10. `year` is
`copyright_year` from 1900 to the next year, else `null`. `rating` is a number from 0 to 5, else
`null`; `reviews` a whole number from 0, else 0; `rating` is `null` when `reviews` is 0. Formats
`PDF`, `eBook`, `Online` give `pdf`, `ebook`, `online`, at most one of each. `page` is `url` when it
starts with `https://open.umn.edu/`, else `null`. `source` is `otl`, `alsoIn` empty.

**A round** (`store.ts`). `.books/otl.json` holds the next page, the number of the round, the
failures of the next page, the time of the last request, `readAt` (the last page read
successfully) and the books with the round each was last seen in. One run reads at most 25 pages
from the next one and asks for no page after 55 minutes. A request waits until 120 s have passed
since the last one, also the last one of an earlier run. A page that fails ends the run; after three
runs that fail on the same page it is passed over. After the last page a new round starts at page 1.
The finished round drops the books that neither it nor the round before saw, and drops nothing when
a page of it was passed over or when it saw fewer than half of the books remembered before it. The
file is written after each page. A file that cannot be read starts a new round and keeps nothing.

`BOOKS_PAGES` is a whole number from 0 to 25 that lowers the pages of a run; 0 sends no request to
open.umn.edu; anything else means 25.

**Warnings.** `npm run books` prints a `::warning::` for a page that failed or was passed over, for a
round that dropped nothing because it saw too few, and for a source with no successful read in 14
days.

**Publishing.** `allBooks` returns the books of every file of `.books/` that is there, sorted by id.
The cache may have been changed or be older than a rule, so it checks the shape of each book, applies
`keptLink` to each link again, drops a book left without one, keeps one book of each id and leaves
out the ids of `data/library-excluded.json`. `writeBooks` writes `books.json` from it, when the list
is not empty, with `readAt` the latest `readAt` of the files. `fetch-events.ts` only calls it after
the events and prints its problems as warnings.

**Jobs.** `books.yml`: daily (`47 0 * * *`) and by hand, only on `main`, one run at a time
(`concurrency: books`, no cancel), `timeout-minutes: 90`; checkout without credentials, Node from
`.nvmrc` without a package cache, `actions/cache/restore` of `path: .books` with key
`books-${{ github.run_id }}-${{ github.run_attempt }}` and `restore-keys: books-`, `npm ci
--ignore-scripts`, `npm run books`, `actions/cache/save` of the same path and key when not
cancelled. The `data` job of `site.yml` restores `.books` with the same `path` value and saves
nothing. `npm run books` prints the number of books of each topic.

**`docs/sources.md`:** a section "Books": what is taken of the Open Textbook Library (title, authors,
year, licence, subjects, rating and number of reviews, a short excerpt, links), its CC BY 4.0, the
credit and link we give, one request in 120 seconds; and that a book is removed on request by adding
its id to `data/library-excluded.json`. The introduction of the file names "Books" as a second
exception to "read only when under Used", with its own pace.

## Scenarios

| Id | Kind | Given / When / Then | Proof |
| --- | --- | --- | --- |
| S1 | happy | Given a page with an English marketing book, when parsed, then a `Book` with all its fields and no review or biography | test `reads a book of a page` (red at Step 2) |
| S2 | negative | Given books in Spanish, on nursing, without a kept link, with `javascript:` and `web.archive.org` links, markup, an entity and an entity-spelled tag in the title and `rating` "abc", when parsed, then left out or cleaned | test `leaves out what may not be shown` (red at Step 2) |
| S3 | happy | Given each row of the topic tables, when `topicsOfBook`, then its topic | test `gives the topics of the tables` (red at Step 2) |
| S4 | negative | Given "Computer Networks" under Computer Science, "Instructional Design", "Social Security Policy", "Health Policy", when `topicsOfBook`, then software alone, none, none, none | test `does not guess a topic` (red at Step 2) |
| S5 | happy | Given rounds of 30 pages, when runs follow each other, then pages 1–25 and 26–30, a book that two finished rounds missed is gone and one that missed a single round stays; `BOOKS_PAGES=0` asks for nothing | test `reads a round in parts` (red at Step 2) |
| S6 | negative | Given a page that fails, when three runs, then each stops there, the fourth passes it, nothing is dropped at the end of that round and each gives a warning | test `keeps books when pages fail` (red at Step 2) |
| S7 | negative | Given a pause of 120 s, when two requests to one host, one of them failing, or a run that starts just after another, then 120 s lie between | tests `waits after every request` in `get.test.ts` and `waits for the last run` (red at Step 2) |
| S8 | interaction | Given no `.books` folder, or a broken file in it, or an excluded id, when `writeBooks` runs, then it returns, `books.json` is absent or lacks that book | test `never fails the events` in `store.test.ts` (red at Step 2) |
| S9 | interaction | Given the two workflows, when read, then both name `path: .books`, only `books.yml` saves it, permissions are `contents: read` and actions are pinned as in `site.yml` | test `the book jobs share one cache` (red at Step 2) |
| S10 | negative | Given 300 remembered books, when two rounds whose first page says `total_pages: 1`, then 300 stay and a warning says why | test `is not emptied by an odd answer` (red at Step 2) |
| S11 | negative | Given remembered books with a now refused link, a `javascript:` link, a wrong shape or a repeated id, when `allBooks`, then none of them is in the result and ids are unique | test `checks what it remembered` (red at Step 2) |
| S12 | happy | Given files with different `readAt` and one older than 14 days, when written and read, then `books.json` has the latest and the old source is warned of | test `says how old the books are` (red at Step 2) |

## Steps

- [ ] **Step 1: Write the types and the failing tests** named above, with made-up examples in the
  shape the index's facts give.
- [ ] **Step 2: Run them and see them fail.** `npm test -- books get`. Expected: each new test fails
  for the missing function or file.
- [ ] **Step 3: Implement** `rules.ts`, `otl.ts`, the pause of `politeGet` (option `pause` in
  milliseconds, 1,000 as before), `store.ts`, `read-books.ts` (`politeGet({ pause: 120_000, largest:
  5_000_000 })`), the call in `fetch-events.ts`, both workflows and `docs/sources.md`.
- [ ] **Step 4: Run them and see them pass.** `npm test && npm run typecheck && npm run lint`.
- [ ] **Step 5: Try one page live, once.** `BOOKS_PAGES=1 npm run books` (the variable lowers the 25
  pages of a run). Expected: one request, a count of books for each topic, `.books/otl.json` written
  and `git status --short` without it.
- [ ] **Step 6: Commit.**

  ```bash
  git add src/lib/books scripts data/library-excluded.json .github/workflows package.json .gitignore docs/sources.md
  git commit -m "feat(library): read the open textbooks, a part each day"
  ```

## Verify

```bash
npm test -- books get workflow
npm test && npm run typecheck && npm run lint && npm run build && npm run e2e
```

Expected: all pass; proves S1–S12. Step 5 is the live check; its output goes into the PR.

## Done when

- A round is read in parts, never faster than one request in 120 seconds (S5, S6, S7).
- `books.json` holds only English books on our topics with links that may be shown (S1–S4, S11).
- The events are published also when the books cannot be (S8, S9).
- A failed or odd reading keeps the books and says so (S10, S12).
