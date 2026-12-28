# Task 03 — The Library tab and the name "Ascent"

**Goal:** A visitor switches between "Events" and "Library", finds a book by search, topic and
format, and opens it at its source. The site is named Ascent.

**Estimate:** 2 h. **Branch:** `feat/library-03-tab`.
**PR title:** `feat(library): add the Library tab and name the site Ascent`.

**Touches:**

- Create: `src/app/library/page.tsx`, `src/components/tabs.tsx`, `src/components/books/library.tsx`,
  `src/components/books/use-books.ts`, `src/components/books/use-book-query.ts`,
  `src/lib/books/query.ts`, `src/lib/books/query.test.ts`, `src/lib/books/list.ts`,
  `src/lib/books/list.test.ts`, `src/lib/books/sources.ts`, `e2e/library.spec.ts`,
  `e2e/support/books.ts`
- Modify: `src/app/page.tsx` (the tabs), `src/lib/site.ts` (name and description),
  `src/lib/site.test.ts`, `src/components/shell.tsx` (the tabs and the footer),
  `src/components/events/use-query.ts`, `README.md`, and every test or text that names
  "Meetup Browser" (`git grep -il "meetup browser" -- src e2e scripts README.md`)

Start from a `main` that contains the chat panel (PR 26), which changes the same page, frame and
README.

**Interfaces:**

- Consumes: `Book`, `BookLink`, `BookSource` and `public/data/books.json` of task 01; `topics` of
  `src/lib/events/topics.ts`; the classes of `globals.css` (`title`, `chip`, `btn`); `linkOf` of
  `src/lib/events/link.ts`, where PR 26 puts it.
- Produces: `BookQuery` and `parseBooks`, `booksSearch` in `query.ts`; `listBooks(books, query)` in
  `list.ts`; `bookSources: Record<BookSource, { name: string; url: string; licence: string | null }>`.

```ts
export interface BookQuery {
  text: string;
  topic: TopicId[];
  format: BookLink["kind"][];
  sort: "rating" | "year" | "title";
  page: number;
}
```

## Rules the code must hold

**Name.** `siteName` is `Ascent`; `siteDescription` is "Events and books to grow. Meetups,
conferences and free books on technology, digital work in health, energy and finance, marketing,
sales and startups." (the limit of 160 in `site.test.ts` stays). The header, the titles of the pages
and the previews follow. The events
page keeps its heading "Meetups and conferences"; the new page's is "Free books". The repository and
the address stay, so links and `package.json` stay. The logo of the header keeps its `alt`.

**Tabs.** In the header of both pages a `nav` with two `next/link` links, "Events" (`/`) and
"Library" (`/library/`), the current one marked with `aria-current="page"`. From `sm` up they stand
in the existing header row beside the site name and add no height, so that the events table still
starts high; on a phone they take one line below it. Never a plain `<a>`: a reload would lose a key
that is only in memory.

**Address.** `?text=…&topic=…&format=…&sort=…&page=…`, read as `src/lib/events/query.ts` reads
the events: unknown values are left out, `text` is cut at 100 characters, `sort` is `rating` unless
it is `year` or `title`. A change goes back to page 1; typing replaces the step of history, other
changes add one; Back and a shared address show the same list.

**Switching tabs carries nothing over.** After a click on a `Link`, Next writes the new address only
after the new page has rendered once. So `use-book-query.ts` and `use-query.ts` take the first state
from the address only when `window.location.pathname` is `basePath` and the page's own path, else the
default.

**List.** Search over title and authors, case and accents aside. Any of the chosen topics, and any
of the chosen formats. `rating`: higher first, then more reviews, then title; books without a rating
last. `year`: newer first, unknown last. `title`: A to Z. 25 a page. Only topics that some book has
are offered, grouped as for events.

**A book** shows: title (a link to `page`, else to its first link), authors, year, topics, licence or
"Licence not stated", "4.5 of 5, 8 reviews" when rated, the description, one link for each format
("PDF", "eBook", "Read online"), "From <source>" with `alsoIn` named too, and "Report this book", a
link to `https://github.com/Ethernal-Tech/meetup-browser/issues/new?title=` followed by the encoded
`Book: <id>`. Every outside link is `http` or `https` (`linkOf`) with `rel="noopener noreferrer"`;
a book whose links all fail that is not listed. Words of a source are only ever text.

**States.** Loading; "The books are not here yet." when `books.json` answers 404; "The books could
not be loaded." with "Try again" for another failure or a file of another shape; "No books match"
with a button that clears the filters. A count of books stands in a `status`, which gets the focus
after a filter is removed, and beside it "Updated <day>" from `readAt`.

**Credits.** Under the list: the three sources with link and licence, and that no book is kept on
this site. The footer no longer speaks of events alone.

## Scenarios

| Id | Kind | Given / When / Then | Proof |
| --- | --- | --- | --- |
| S1 | happy | Given books with and without ratings, when listed by each sort, filtered and searched, then the order and the books above | test `lists the books` in `list.test.ts` (red at Step 2) |
| S2 | negative | Given `?sort=x&format=exe&topic=nope&page=-1` and a text of 500 characters, when read, then the defaults and 100 characters | test `reads only what it knows` (red at Step 2) |
| S3 | happy | Given books, when the Library tab is opened and a topic chosen, then the books of it, the address has it and Back undoes it | e2e `finds a book` (red at Step 2) |
| S4 | negative | Given `books.json` answers 404, 500, or has another shape, when the tab is opened, then the message of each and no crash | e2e `says why there are no books` (red at Step 2) |
| S5 | negative | Given a `javascript:` link and `<img src=x onerror=…>` as title, when shown, then no such link and the words as text | e2e `shows words of others as text` (red at Step 2) |
| S6 | interaction | Given the events filtered by `?topic=ai&text=x`, when "Library" is chosen, then all books, its tab marked, the header says Ascent; given a filtered library, "Events" shows all events; Back restores each filter | e2e `switches between events and books` (red at Step 2) |
| S7 | interaction | Given a 390 px screen in both themes, when the tab is open, then no sideways scroll | e2e `fits a phone` (red at Step 2) |
| S8 | interaction | Given the built site, when `npm run build`, then `/library/` has the security policy | live: `npm run build && grep -c "Content-Security-Policy" out/library/index.html` → `1` |
| S9 | interaction | Given the tabs in the header, at 1280 × 800, when the events are shown, then the first row still starts under 400 px | live: `npm run e2e -- events` → `the table starts high` passes, unchanged |
| S10 | happy | Given `books.json` with a `readAt`, when the tab is shown, then "Updated" and that day stand by the count | e2e `finds a book` (red at Step 2) |

## Steps

- [x] **Step 1: Write the failing tests** named above; `serveBooks` in `e2e/support/books.ts`
  answers `**/data/books.json`.
- [x] **Step 2: Run them and see them fail.** `npm test -- books site; npm run e2e -- library`.
  Expected: each new test fails.
- [x] **Step 3: Implement** the query, the list, the page, the tabs, the name and the README (what the
  Library lists, the three sources, `npm run books`).
- [x] **Step 4: Run them and see them pass.** `npm test && npm run typecheck && npm run lint && npm
  run build && npm run e2e`.
- [x] **Step 5: Look at it.** Screenshots at 1280 and 390 px, light and dark, with the books of task
  01's live page if present, else made-up ones. Expected: no console error, no sideways scroll.
- [x] **Step 6: Commit.**

  ```bash
  git add src e2e README.md
  git commit -m "feat(library): add the Library tab and name the site Ascent"
  ```

## Verify

```bash
npm test && npm run typecheck && npm run lint && npm run build && npm run e2e
grep -c "Content-Security-Policy" out/library/index.html
git grep -il "meetup browser" -- src e2e README.md
```

Expected: all pass, `1`, and no output of the last command; proves S1–S10.

## Done when

- A book can be found, filtered, sorted and opened at its source, and the address holds the choices
  (S1–S3, S10).
- Nothing of a source can become a script or markup, and every failure has its words (S4, S5).
- Both tabs work on a phone, the site is named Ascent and the events are as before (S6–S9).
