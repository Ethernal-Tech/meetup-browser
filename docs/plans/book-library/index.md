# Library of free books — implementation plan

> **For agentic workers:** run this plan with `/core:execute docs/plans/book-library`. Implementers
> and reviewers receive this index plus their own `task-NN.md` only. Steps use checkbox (`- [ ]`)
> syntax; only the executing session ticks them.

**Goal:** A tab "Library" lists complete free books on the topics of the events, read by itself
from three open sources, and the site takes the name "Ascent".

**Architecture:** A daily job of its own (`books.yml`) reads the sources and remembers the books in
`.books/`, cached by GitHub. The job that publishes the site restores that folder, without any
request to a book source, and writes `public/data/books.json`. The page `/library/` loads that file.
Rules are pure functions with tests that use no network.

**Tech stack:** Node 22, TypeScript, Next.js static export, React 19, Vitest, Playwright, GitHub
Actions. No new dependency.

**Spec:** `docs/superpowers/specs/2026-12-26-ascent-details-library-design.md`, "Library" and
"Name". Where this plan differs, `review.md` says why.

## Global constraints

- No new runtime dependency. Do not change `package-lock.json`.
- Tests never use the network. Saved examples are small and made up in the shape of the source.
- No book file is downloaded, stored or served. No cover.
- What a source says is data: it is never rendered as HTML, never run, never passed to a command,
  and a value of it in a log goes through `quoted`.
- No regular expression over a whole file or page: split into lines or parts first.
- open.umn.edu gets at most one request in 120 seconds; every other host at most one in a second.
- Reviews, and the biographies of authors, are neither stored nor published.
- The repository is public: nothing about the owner's company or plans goes into it.
- Actions are pinned by the same commit ids as in `site.yml`. Permissions are `contents: read`.
- Conventional commits with a lowercase scope. Pushes of task branches and draft PRs are part of the
  run; merges are the owner's.

## Facts verified while planning (26 and 27 December 2026)

| Fact | Result | Source |
| --- | --- | --- |
| `robots.txt` of Open Textbook Library | `Allow: /`, `Crawl-delay: 120` | `https://open.umn.edu/robots.txt` |
| Licence of its content | CC BY 4.0, use of any kind with attribution | `https://open.umn.edu/opentextbooks/license.xml` |
| Its JSON | `/opentextbooks/textbooks.json?page=N`: `data` (10 books) and `links.total_pages` (207), `links.total_count` (2061); `per_page` is ignored; ids ascend | the same site |
| A book there | `id`, `title`, `copyright_year`, `license` (such as `Attribution-NonCommercial-ShareAlike`), `language` (`eng`), `description`, `contributors[{contribution:"Author", first_name, middle_name, last_name}]`, `subjects[{name}]`, `formats[{type, url}]` with types `PDF`, `eBook`, `Online` and others, `rating` (a string such as `"4.5"`), `textbook_reviews_count`, `url` | the same |
| Size of one of its pages | about 520 kB, mostly reviews | the same |
| Its CSV export | 1932 rows, no language and no rating, so not used | `/opentextbooks/download.csv` |
| OpenStax list | `/apps/cms/api/books/?format=json` redirects to `/apps/cms/api/v2/pages/30/`: `books[{id, slug, title, book_state}]`, 111 books, 73 `live`; `slug` is `books/<slug>` | `https://openstax.org` |
| One OpenStax book | `/apps/cms/api/v2/pages/<id>/`: `title`, `publish_date`, `license_url`, `authors[{value:{name}}]`, `book_subjects[{subject_name}]`, `pdf_url`, `webview_rex_link`, `meta.locale`, `meta.slug` (without `books/`) | the same |
| OpenStax terms | each book has its own Creative Commons licence; other text and covers are all rights reserved | its terms of use, `openstax.org/tos` |
| OpenStax `robots.txt` | `/apps/cms/api` allowed (only `/apps/cms/api/spike` is not) | `https://openstax.org/robots.txt` |
| Free Programming Books | CC BY 4.0; branch `main`; `books/free-programming-books-subjects.md` (about 900 entries) and `-langs.md` (about 1900) | `github.com/EbookFoundation/free-programming-books` |
| A GitHub cache | another workflow on the default branch can restore it; its version depends on `path`; dropped after 7 days unused; 10 GB a repository | [dependency caching](https://docs.github.com/en/actions/reference/workflows-and-actions/dependency-caching) |
| One job on a GitHub runner | at most 6 hours | [limits](https://docs.github.com/en/actions/reference/limits) |

Not verified: how GitHub delays or stops scheduled runs. The daily commit of `site.yml` keeps the
repository active, as its comment says.

## Review focus

1. **A copy that is not free to link.** A link to archive.org or a refused host, a book on the
   owner's list, a description or cover of OpenStax (tasks 01, 02).
2. **Too many requests.** open.umn.edu asked again inside 120 seconds, also after a failure or a
   redirect (task 01).
3. **A library that empties itself.** A round read half, a source that fails or answers with little,
   a lost cache (tasks 01, 02).
4. **A hostile source.** `javascript:` links, markup and invisible characters in a title, a file of
   many megabytes, a number that is no number (tasks 01, 02, 03).
5. **A wrong topic.** "Computer Networks" as Networking, "Instructional Design" as design, "Social
   Security" as cybersecurity (task 01).

## Shared interfaces

| Name | Value or signature | Produced by | Used by |
| --- | --- | --- | --- |
| `BookSource` in `src/lib/books/types.ts` | `"otl" \| "openstax" \| "fpb"` | 01 | 02, 03 |
| `BookLink` there | `{ kind: "pdf" \| "ebook" \| "online"; url: string }` | 01 | 02, 03 |
| `Book` there | `{ id: string; title: string; authors: string[]; year: number \| null; topics: TopicId[]; licence: string \| null; description: string \| null; rating: number \| null; reviews: number; links: BookLink[]; page: string \| null; source: BookSource; alsoIn: BookSource[] }` | 01 | 02, 03 |
| `public/data/books.json` | `{ "readAt": string, "books": Book[] }`; `readAt` is the time of the latest successful read of any source; absent until a book was read | 01 | 02, 03 |
| `Book.id` | `` `${source}-${12 hex of sha256 of the source's key}` ``; the key is the source's id (`otl`), the page id (`openstax`), or the address, a line break and the title in lower case (`fpb`); unique in `books.json` | 01 | 02, 03 |
| `topicsOfBook` in `scripts/books/rules.ts` | `(subjects: string[], title: string) => TopicId[]`, empty means the book is left out | 01 | 02 |
| `keptLink` there | `(address: string) => boolean` | 01 | 02 |
| `licenceName` there | `(value: unknown) => string \| null`, for the words of the textbook library | 01 | 01 |
| `bookId` there | `(source: BookSource, key: string) => string` | 01 | 02 |
| `.books/` | the folder of remembered books, one file for each source: `otl.json`, `openstax.json`, `fpb.json` | 01 | 02 |
| `allBooks` in `scripts/books/store.ts` | `(folder: string, excluded: Excluded[]) => Promise<Book[]>`, `Excluded` an id or `{ title, author? }` | 01 | 02 |

## Tasks

| # | Task | PR title | Estimate | Impl. | Review | Depends | Wave |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 01 | Textbooks, read slowly | `feat(library): read the open textbooks, a part each day` | 1.5 h | sonnet | sonnet | – | 1 |
| 02 | The other sources, each book once | `feat(library): add OpenStax and the free programming books` | 1 h | sonnet | sonnet | 01 | 2 |
| 03 | The Library tab and the name | `feat(library): add the Library tab and name the site Ascent` | 2 h | sonnet | sonnet | 01 | 2 |

Estimates are the time of one engineer working with Claude, from the start of a task to its PR,
written before the tasks start: 4.5 h.

No budget: the earlier plans have no wave line with a plan total.

Shared files: none.

Max parallel: 2 (the second wave has two tasks with no common file).

Pre-review: on

Task format: v2

## Order

01 first. 02 and 03 in either order, and 03 only after the chat panel (PR 26) is merged. A security
review goes with 01 (a job reads files of others) and with 03 (the page shows them).

## Workflow

`/core:execute`: a branch and a draft PR for each task, verification from real output, a code review,
and a security review where this index says so. No departures.

## Plan done when

- `npm test`, `npm run typecheck`, `npm run lint`, `npm run build` and `npm run e2e` pass on `main`
  with all three merged.
- The published site is named Ascent and its Library tab lists books of all three sources. The
  textbooks are complete about nine days after the first run of `books.yml`.
