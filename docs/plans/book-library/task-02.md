# Task 02 — OpenStax and Free Programming Books, each book once

**Goal:** The two other sources are read once a week, and a book that more than one source lists is
published once, with all of them named.

**Estimate:** 1 h. **Branch:** `feat/library-02-sources`.
**PR title:** `feat(library): add OpenStax and the free programming books`.

**Touches:**

- Create: `scripts/books/openstax.ts`, `scripts/books/openstax.test.ts`, `scripts/books/fpb.ts`,
  `scripts/books/fpb.test.ts`, `scripts/books/merge.ts`, `scripts/books/merge.test.ts`
- Modify: `scripts/books/store.ts` (`allBooks` merges; a weekly source), `scripts/books/store.test.ts`,
  `scripts/read-books.ts`, `docs/sources.md`

**Interfaces:**

- Consumes: `Book`, `BookLink`, `topicsOfBook`, `keptLink`, `licenceName`, `bookId`, `allBooks` and
  `.books/` of task 01.
- Produces: `mergeBooks(books: Book[], excluded: ReadonlySet<string>): Book[]` in `merge.ts`;
  `.books/openstax.json` and `.books/fpb.json`, each `{ readAt: string; books: (Book & { seenAt:
  number })[] }`, `readAt` an ISO date as task 01 reads it. `writeBooks` publishes through `booksOf`,
  so the merge and the excluded ids belong there (`allBooks` uses the same), not beside it. The
  OpenStax reader has its own licence function (`licenceName` is for the words of the textbook
  library) and passes `yearOf` the first four characters of `publish_date`.

## Rules the code must hold

**OpenStax.** The list is `https://openstax.org/apps/cms/api/books/?format=json`; `get.ts` refuses a
redirect, so the address it leads to, `https://openstax.org/apps/cms/api/v2/pages/30/`, is the one
in the code. Of each entry with `book_state` `live`, the book is read at
`https://openstax.org/apps/cms/api/v2/pages/<id>/`; an `id` that is not a whole number is passed
over; at most 200 books. Taken: `title`; authors from `authors[].value.name`, at most 10; `year`
from `publish_date`; licence from `license_url`, a `creativecommons.org/licenses/<code>/` address,
as `CC <CODE>`; subjects from `book_subjects[].subject_name`; `pdf` from `pdf_url` on
`assets.openstax.org`; `online` from `webview_rex_link` on `openstax.org`; `page`
`https://openstax.org/details/books/<slug>` when the book's own `meta.slug` is `[a-z0-9-]+` (the
`slug` of the list has `books/` in front). Only `meta.locale` `en`. `description` is `null` and no
cover is taken: the terms reserve them. The key of `bookId` is the page id.

**Free Programming Books.** The two files at
`https://raw.githubusercontent.com/EbookFoundation/free-programming-books/main/books/`. Read line by
line; a line longer than 2,000 characters is passed over. A heading is a line of `###` or `####`;
the sections `Index` and every `Meta-Lists` are passed over. An entry is `* [Title](url)`, then
perhaps authors after ` - ` or ` – `, then notes in brackets. Non-breaking spaces and backticks are
read as spaces. Authors end at the first `(` or `*(`, split at commas, at most 10. A licence is a
note that is `CC BY`, `CC BY-SA`, `CC BY-NC`, `CC BY-NC-SA`, `CC BY-ND`, `CC BY-NC-ND` or `CC0`,
perhaps with a version; any other note gives none. The link is `pdf` when the notes say `PDF` or the
address ends with `.pdf`, else `online`; a further `[(PDF)](url)` in the line adds `pdf`. Subjects
are the headings the entry stands under, and `Computer Science`, except for entries under
`Mathematics` that are not under `Mathematics For Computer Science`. `year`, `description`, `rating`
are `null`, `reviews` 0, `page` `null`. The key of `bookId` is the address, a line break and the
title in lower case (one address can hold two books).

**Weekly.** `npm run books` reads each of the two when its file is older than 6 days, after the
textbooks of the day, with one request in a second (a `politeGet()` of its own; open.umn.edu keeps
its 120 s). A source fails when any of its files or book pages cannot be read, or when it gives fewer
than half as many books as remembered: then its file stays whole, `readAt` is unchanged, so the next
day tries again, and a warning says so. A source never fails the run.

**Unseen books and limits** (rules of task 01's review, for every source). A complete read joins the
remembered books: it adds and updates them and marks them seen; one it does not list stays until it
was last seen more than 30 days before, then leaves. A read that saw fewer than half still marks what
it saw and lets those old books go, so planted books cannot stay; `readAt` stays. A read that failed
changes nothing. A first read with no book at all is a failure. No weekly request is made more than
70 minutes after the run began. Each source remembers and publishes at most its own share: textbooks
4,000, OpenStax 1,000, programming books 5,000; a file over its share is left out of `books.json`
alone, with a warning, and the others are published.

**Each book once** (`mergeBooks`). Two books are one when their titles are equal after: lower case,
punctuation (but not `+` or `#`) and double spaces removed, a trailing edition (`2e`, `3rd edition`, `second edition`)
removed; and also their authors share a last name, or they share a link, or one has no authors and a
link of each is on the same host. The
one kept is by source `otl`, then `openstax`, then `fpb`; it takes the link kinds it lacks, the
topics of both, a licence and a description only when it has none and never a description from
OpenStax; `alsoIn` names the other sources, each once. Books of one source are merged too (the two
programming lists repeat entries). `allBooks` passes the excluded ids to `mergeBooks`, which drops a
whole group when the id of any member is among them, and returns the merged list.

**`docs/sources.md`:** under "Books": OpenStax (facts and links only, because its terms reserve other
text and covers; named and linked) and Free Programming Books (CC BY 4.0, credit and link; its links
lead to sites that we do not check one by one, so a book is removed on request).

## Scenarios

| Id | Kind | Given / When / Then | Proof |
| --- | --- | --- | --- |
| S1 | happy | Given a live English book whose list slug is `books/x` and `meta.slug` `x`, when parsed, then a `Book` with licence `CC BY-NC-SA`, pdf and online links, `page` `https://openstax.org/details/books/x` and no description | test `reads an OpenStax book` (red at Step 2) |
| S2 | negative | Given a retired book, a Spanish one, an `id` of `"../x"`, a `pdf_url` on another host, when read, then none is taken or the link is dropped | test `takes only what OpenStax offers` (red at Step 2) |
| S3 | happy | Given lists with headings, a licence note in backticks with a non-breaking space, authors after an en dash, a second PDF link, when parsed, then the books with those authors, licence, links and topics | test `reads the programming lists` (red at Step 2) |
| S4 | negative | Given a Meta-Lists section, "College Trigonometry" under `Mathematics`, an archive.org link, a `javascript:` link, markup in a title, a line of 100,000 characters, when parsed, then nothing of them | test `leaves out the lists' other lines` (red at Step 2) |
| S5 | happy | Given one book in all three sources, when merged, then one book of `otl` with `alsoIn` both others | test `shows a book once` (red at Step 2) |
| S6 | negative | Given two books "Algorithms" of different authors and no shared link, and "Machine Learning" with an author on one host and without on another, when merged, then each stays two | test `keeps different books apart` (red at Step 2) |
| S7 | negative | Given a remembered source of 100 books, when it gives 10, or one of its two lists fails, or one of three OpenStax books fails, then the 100 stay and `readAt` is as before | test `keeps what a source had` (red at Step 2) |
| S8 | interaction | Given an excluded id of the merged-away book, when `allBooks`, then the book is not there | test `removes a merged book` (red at Step 2) |
| S9 (round 0) | negative | Given a weekly source that lists or remembers more than its share, when read, then its file never holds more, known books are updated, new ones are left out and a warning says so | test `remembers at most its share of a weekly source` (red at Step 2) |
| S10 (round 0) | negative | Given `openstax.json` over its share and good `otl.json` and `fpb.json`, when `writeBooks`, then `books.json` holds the other two, a warning names openstax, and `allBooks` gives the same books | test `leaves out only the source over its limit` (red at Step 2) |
| S11 (round 0) | negative | Given every source at its share, when `writeBooks`, then `books.json` is written with at most 10,000 books | test `publishes within the limit` (red at Step 2) |
| S12 (round 0) | happy | Given a book of a weekly source last seen more than 30 days ago and one seen exactly 30 days ago, when a successful read lists neither, then the first leaves and the second stays | test `lets an unseen weekly book go after 30 days` (red at Step 2) |
| S13 (round 0) | negative | Given a weekly source with no successful read for more than 30 days, when its read fails, or on the first success after the gap, then a failure drops nothing, and a success drops only what that read did not see | test `lets no book go while a source cannot be read` (red at Step 2) |
| S14 (round 0) | interaction | Given a bad answer that planted more books than the source has, when the real list returns (fewer than half of those remembered) every week, then the planted books leave after 30 days and the real ones stay | test `lets planted books go` (red at Step 2) |
| S15 (round 0) | negative | Given a remembered weekly book with no time of last sight, a non-number or a future time, when loaded, then it counts as seen now | test `counts a weekly book without a time as seen now` (red at Step 2) |
| S16 (round 0) | interaction | Given one book in two files and one member's id excluded, when `writeBooks`, then `books.json` holds neither; without the exclusion it holds one, with `alsoIn` | test `publishes a merged book once` (red at Step 2) |
| S17 (round 0) | interaction | Given only weekly files written by the weekly reader, when `writeBooks` and `staleSources`, then `books.json` is written with a string `readAt`, the latest of them, and no "never read" warning appears | test `publishes what the weekly reader wrote` (red at Step 2) |
| S18 (round 0) | happy | Given a file read exactly 6 days ago, one older, none, or an unreadable one, when `npm run books` runs with `BOOKS_PAGES=0`, then only the first is not asked, the others are read, and an unreadable file is warned about | test `reads a source once a week` (red at Step 2) |
| S19 (round 0) | negative | Given nothing remembered, when the OpenStax list has another shape or no live book, or a programming file has no entry (an error page with status 200), then the read fails, no file is written and the next day asks again | test `does not take an empty first read` (red at Step 2) |
| S20 (round 0) | negative | Given book pages that answer very slowly, when the weekly read reaches its time bound (counted with the textbooks' time of the same run), then it stops as a failure, the file stays and the run ends inside the job's time | test `stops a slow weekly read` (red at Step 2) |
| S21 (round 0) | negative | Given a weekly source that throws (request, parse or write of its file), when `npm run books` runs, then the other source and the textbook memory are kept, the run succeeds, and the source's message is in a warning through `quoted` | test `never fails the run` (red at Step 2) |
| S22 (round 0) | negative | Given "Programming in C", "Programming in C++" and "Programming in C#" with no authors on one host, or two titles that are only punctuation, when `mergeBooks`, then each stays separate | test `keeps different books apart` (red at Step 2) |
| S23 (round 0) | negative | Given three books where A matches B and B matches C but A does not match C, when `mergeBooks` gets them in any order, then the result is the same, and excluding any member drops the whole group | test `merges whatever the order` (red at Step 2) |
| S24 (round 0) | happy | Given merged books with different link kinds, topics, licences and descriptions, two of one source, and a remembered OpenStax entry that carries a description, when merged, then links are in pdf, ebook, online order, topics in filter order, `alsoIn` has no own source and no repeat, no OpenStax description appears, and the list is sorted by id | test `takes what the kept book lacks` (red at Step 2) |
| S25 (round 0) | happy | Given one address and title under two headings or in both programming files, when read, then one book with the topics of both and one id | test `joins a repeated entry` (red at Step 2) |
| S26 (round 0) | negative | Given a `####` Meta-Lists followed by another heading, and a `###` after a `####`, when parsed, then skipping ends at the next heading and the old subheading gives no subject | test `keeps each heading to its section` (red at Step 2) |
| S27 (round 0) | happy | Given an address containing parentheses and a title containing brackets, when parsed, then both are whole | test `reads an entry with brackets` (red at Step 2) |
| S28 (round 0) | negative | Given `publish_date` `2021-03-10`, empty or not a date, and a `license_url` with `http`, another host or no licence code, when parsed, then the year is 2021 or `null`, and the licence is `CC <CODE>` only for a creativecommons.org licence address | test `reads an OpenStax year and licence` (red at Step 2) |
| S29 (round 0) | negative | Given OpenStax titles and authors with tags, entities or invisible characters, `meta.slug` `../x`, and `pdf_url` on `assets.openstax.org.example.org` or with user info, when parsed, then the text is plain and `page` or the link is dropped | test `takes only what OpenStax offers` (red at Step 2) |

## Steps

- [x] **Step 1: Write the failing tests** named above, with made-up examples.
- [x] **Step 2: Run them and see them fail.** `npm test -- books`. Expected: each new test fails.
- [x] **Step 3: Implement** the two readers, `merge.ts`, the weekly reading and `docs/sources.md`.
- [x] **Step 4: Run them and see them pass.** `npm test && npm run typecheck && npm run lint`.
- [x] **Step 5: Read both sources live, once.** `BOOKS_PAGES=0 npm run books`. Expected: no request
  to open.umn.edu, a count of books for each source and the counts by topic, both files in `.books/`.
- [x] **Step 6: Commit.**

  ```bash
  git add scripts docs/sources.md
  git commit -m "feat(library): add OpenStax and the free programming books"
  ```

## Verify

```bash
npm test -- books
npm test && npm run typecheck && npm run lint && npm run build && npm run e2e
```

Expected: all pass; proves S1–S8. Step 5 is the live check; its counts go into the PR.

## Done when

- Each of the three sources gives books, weekly or daily, and keeps them when it fails (S1–S4, S7).
- A book is listed once, with every source named (S5, S6, S8).

## Plan revision

**Problem** (review round 1, 27 December 2026): a removed book comes back under another id once the
removed listing leaves the memory; an OpenStax page and a list's link to it are not compared; an
entry without authors joins two different books; organisations merge by their last word.

**Why the steps did not hold:** removal was by id only, and the merge rules named links and last
names without these cases.

**New steps** (tests first for each):

- [ ] **Step 7: A removal stays.** `data/library-excluded.json` holds ids and entries
  `{ "title": string, "author"?: string }`. A listing matches an entry when the titles are equal as
  `mergeBooks` compares them and either the entry names no author, the listing has none, or they
  share a last name. A group with a matching member is left out. Any other shape of the file is a
  problem and nothing is published. An excluded book stays out after the source that first listed it
  is lost. `docs/sources.md` says how to remove a book, with this form first. `allBooks` and
  `mergeBooks` take these entries; the index's Shared interfaces says so.
- [ ] **Step 8: A page is an address.** `page`, when set, is compared as a link is (not for the
  same-host rule).
- [ ] **Step 9: No bridge.** Books with authors are grouped first; one without authors joins only
  when exactly one group matches it. The result does not depend on the order (S23 still holds).
- [ ] **Step 10: Names of groups of people.** A name with contributors, foundation, community, team,
  press, project or documentation is compared whole, not by its last word.
- [ ] **Step 11: The merge stays fast.** The names of a book are a set, at most 20 after the split.
  Books are joined through maps by name, address and host, not by comparing every pair. A test: 5,000
  books of one title with many names merge within a few seconds.
- [ ] **Step 12: One book for each id in a weekly memory.** A weekly file is taken with one book for
  each id, and only ids of its own source, before anything is counted. A test: a file of 1,000 copies
  and a normal read give every listed book and a new `readAt`.
- [ ] **Step 13: A removal finds the person.** For removal only, both sides are compared by the whole
  name and by the last name of each part split at "and" or "&". Merging keeps the narrow names. Tests:
  "Ada Example and Sample University" matches `Ada Example`; "William H. Press" matches `W. H. Press`.
- [ ] **Step 14: An address before a host.** A book without authors looks for a group by address
  first, and by host only when no address matches. Test: two groups on one host, the third book with
  the address of one.
- [ ] **Step 15: What the removal promises.** `docs/sources.md` says: for a book with more than one
  source, leave out `author` or add an entry for each author its listings name; a listing without
  authors can take a namesake's book of that title with it. The "stays out" sentence claims no more.
