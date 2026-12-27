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
  `.books/openstax.json` and `.books/fpb.json`, each `{ readAt: number; books: Book[] }`.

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

**Each book once** (`mergeBooks`). Two books are one when their titles are equal after: lower case,
punctuation and double spaces removed, a trailing edition (`2e`, `3rd edition`, `second edition`)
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

## Steps

- [ ] **Step 1: Write the failing tests** named above, with made-up examples.
- [ ] **Step 2: Run them and see them fail.** `npm test -- books`. Expected: each new test fails.
- [ ] **Step 3: Implement** the two readers, `merge.ts`, the weekly reading and `docs/sources.md`.
- [ ] **Step 4: Run them and see them pass.** `npm test && npm run typecheck && npm run lint`.
- [ ] **Step 5: Read both sources live, once.** `BOOKS_PAGES=0 npm run books`. Expected: no request
  to open.umn.edu, two counts of books by topic, both files in `.books/`.
- [ ] **Step 6: Commit.**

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
