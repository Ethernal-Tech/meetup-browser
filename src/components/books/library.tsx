"use client";

// The list of the books with its search, filters, order and pages. What it shows stands in the address.
import { useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { PageButton, StarIcon } from "@/components/icons";
import { followable, listBooks, offeredTopics } from "@/lib/books/list";
import { bookFormats, bookSorts, type BookQuery } from "@/lib/books/query";
import { bookSources } from "@/lib/books/sources";
import type { Book, BookLink } from "@/lib/books/types";
import { dayOf, pageOf, written } from "@/lib/events/list";
import { groupOf, topics, type TopicId } from "@/lib/events/topics";
import { useBookQuery } from "./use-book-query";
import { useBooks } from "./use-books";

const formatNames: Record<BookLink["kind"], string> = { pdf: "PDF", ebook: "eBook", online: "Read online" };
const sortNames: Record<BookQuery["sort"], string> = {
  rating: "Highest rated",
  year: "Newest first",
  title: "Title (A–Z)",
};
const perPage = 25;
const reportAt = "https://github.com/Ethernal-Tech/meetup-browser/issues/new?title=";

const booksCount = (count: number) => `${count} ${count === 1 ? "book" : "books"}`;

export function Library() {
  const [query, change] = useBookQuery();
  const [loaded, retry] = useBooks();
  /** Only a narrow screen hides the filters. */
  const [shown, setShown] = useState(false);
  const count = useRef<HTMLParagraphElement>(null);
  const books = useMemo(() => (loaded.state === "ready" ? followable(loaded.books) : []), [loaded]);
  const offered = useMemo(() => offeredTopics(books), [books]);
  const found = useMemo(() => listBooks(books, query), [books, query]);

  if (loaded.state === "loading") return <p role="status">Loading the books…</p>;
  if (loaded.state === "absent") return <p>The books are not here yet.</p>;
  if (loaded.state !== "ready") {
    return (
      <div role="alert" className="flex flex-wrap items-center gap-4">
        <p>The books could not be loaded.</p>
        <button type="button" className="btn" onClick={retry}>
          Try again
        </button>
      </div>
    );
  }

  const page = pageOf(found, { page: query.page, size: perPage });
  // Read here, for only the browser knows the visitor's zone.
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const focusCount = () => count.current?.focus();
  const turn = (number: number) => {
    change({ page: number });
    document.getElementById("books")?.scrollIntoView();
  };
  // What is above the count goes first, then the focus moves to where the count now is.
  const clear = () => {
    flushSync(() => change({ text: "", topic: [], format: [] }));
    focusCount();
  };
  const chips = [
    ...query.topic.map((id) => ({
      label: `Topic: ${topics[id]}`,
      next: { topic: query.topic.filter((one) => one !== id) },
    })),
    ...query.format.map((kind) => ({
      label: `Format: ${formatNames[kind]}`,
      next: { format: query.format.filter((one) => one !== kind) },
    })),
  ];

  // A list with nothing in it has its own button for this, below.
  const offersClear = page.total > 0;

  return (
    <div className="flex flex-col gap-4">
      <search className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <input
            type="search"
            className="field min-w-0 flex-1 basis-64"
            aria-label="Search books"
            placeholder="Search title or author…"
            maxLength={100}
            value={query.text}
            onChange={(event) => change({ text: event.target.value }, query.text !== "")}
          />
          <label className="flex items-center gap-2">
            Sort by
            <select
              className="field"
              value={query.sort}
              onChange={(event) => change({ sort: event.target.value as BookQuery["sort"] })}
            >
              {bookSorts.map((sort) => (
                <option key={sort} value={sort}>
                  {sortNames[sort]}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="btn lg:hidden"
            aria-expanded={shown}
            aria-controls="book-filters"
            onClick={() => setShown(!shown)}
          >
            Filters{chips.length > 0 && ` (${chips.length})`}
            <span aria-hidden>{shown ? "▴" : "▾"}</span>
          </button>
        </div>
        {(chips.length > 0 || (query.text && offersClear)) && (
          <div className="flex flex-wrap items-center gap-2">
            {chips.map(({ label, next }) => (
              <button
                key={label}
                type="button"
                className="chip chip-on max-w-full"
                aria-label={`Remove ${label}`}
                onClick={() => {
                  focusCount();
                  change(next);
                }}
              >
                <span className="truncate">{label}</span>
                <span aria-hidden>✕</span>
              </button>
            ))}
            {offersClear && (
              <button type="button" className="min-h-10 cursor-pointer text-link underline" onClick={clear}>
                Clear all filters
              </button>
            )}
          </div>
        )}
      </search>

      <div className="grid items-start gap-x-8 gap-y-4 lg:grid-cols-[15rem_minmax(0,1fr)]">
        <div
          id="book-filters"
          className={`flex flex-col gap-4 max-lg:border max-lg:border-line max-lg:bg-surface max-lg:p-3 ${shown ? "" : "max-lg:hidden"}`}
        >
          <fieldset>
            <legend className="font-semibold">Topics</legend>
            {offered.map((group) => (
              <div key={group.name} role="group" aria-label={group.name}>
                <p aria-hidden className="mt-2 text-sm text-muted">
                  {group.name}
                </p>
                <div className="flex flex-wrap gap-x-4 lg:flex-col">
                  {group.topics.map((id) => (
                    <Box key={id} name={topics[id]} value={id} chosen={query.topic} onChange={(topic) => change({ topic })} />
                  ))}
                </div>
              </div>
            ))}
          </fieldset>
          <fieldset>
            <legend className="font-semibold">Format</legend>
            <div className="flex flex-wrap gap-x-4 lg:flex-col">
              {bookFormats.map((kind) => (
                <Box
                  key={kind}
                  name={formatNames[kind]}
                  value={kind}
                  chosen={query.format}
                  onChange={(format) => change({ format })}
                />
              ))}
            </div>
          </fieldset>
          <button
            type="button"
            className="btn btn-primary self-start lg:hidden"
            onClick={() => {
              flushSync(() => setShown(false));
              focusCount();
            }}
          >
            Show {booksCount(found.length)}
          </button>
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          <div id="books" className="flex flex-wrap items-center justify-between gap-2 scroll-mt-4">
            {/* Always here, so that the focus has where to go. */}
            <p ref={count} role="status" tabIndex={-1} className="font-semibold">
              {page.total === 0
                ? "No books match"
                : `${page.from}–${page.to} of ${booksCount(page.total)}`}
            </p>
            <p className="text-sm text-muted">Updated {written(dayOf(new Date(loaded.readAt), zone))}</p>
          </div>

          {page.total === 0 ? (
            <button type="button" className="btn self-start" onClick={clear}>
              Clear the filters
            </button>
          ) : (
            <>
              <ul className="grid gap-3 xl:grid-cols-2">
                {page.items.map((book) => (
                  <BookCard key={book.id} book={book} />
                ))}
              </ul>
              <nav aria-label="Pages" className="flex flex-wrap items-center justify-end gap-2">
                <PageButton name="First" disabled={page.page === 1} onClick={() => turn(1)} />
                <PageButton name="Previous" disabled={page.page === 1} onClick={() => turn(page.page - 1)} />
                <span className="px-1 max-sm:order-first max-sm:w-full max-sm:text-right">
                  Page {page.page} of {page.pages}
                </span>
                <PageButton name="Next" disabled={page.page === page.pages} onClick={() => turn(page.page + 1)} />
                <PageButton name="Last" disabled={page.page === page.pages} onClick={() => turn(page.pages)} />
              </nav>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/** One value of a filter. */
function Box<T extends string>({
  name,
  value,
  chosen,
  onChange,
}: {
  name: string;
  value: T;
  chosen: T[];
  onChange: (values: T[]) => void;
}) {
  return (
    <label className="flex min-h-9 cursor-pointer items-center gap-2 hover:bg-quiet">
      <input
        type="checkbox"
        className="size-4 shrink-0 accent-link"
        checked={chosen.includes(value)}
        onChange={(event) =>
          onChange(event.target.checked ? [...chosen, value] : chosen.filter((one) => one !== value))
        }
      />
      <span className="min-w-0 [overflow-wrap:anywhere]">{name}</span>
    </label>
  );
}

/** Five stars, filled as far as the rating goes. The words beside them say it to a screen reader. */
function Stars({ rating }: { rating: number }) {
  const five = (filled: boolean) => [1, 2, 3, 4, 5].map((n) => <StarIcon key={n} filled={filled} />);
  return (
    <span data-stars aria-hidden className="relative mr-1.5 inline-flex align-text-bottom text-link [&_svg]:size-4 [&_svg]:shrink-0">
      {five(false)}
      {/* The same stars, filled, over the first ones and cut off at the rating. */}
      <span
        data-filled
        className="absolute inset-y-0 left-0 flex overflow-hidden"
        style={{ width: `${Math.min(5, Math.max(0, rating)) * 20}%` }}
      >
        {five(true)}
      </span>
    </span>
  );
}

const NewTab = () => <span className="sr-only"> (opens in a new tab)</span>;

/** One book. Every word of a source is only text, and `followable` left the links that may be followed. */
function BookCard({ book }: { book: Book }) {
  const title = `book-${book.id}`;
  const outside = { target: "_blank", rel: "noopener noreferrer" } as const;
  const sorted = book.topics.filter((id) => groupOf(id)).map((id: TopicId) => topics[id]);
  return (
    <li data-book className="flex min-w-0">
      <article
        aria-labelledby={title}
        className="flex min-w-0 flex-1 flex-col gap-2 border border-line bg-surface p-4 [overflow-wrap:anywhere]"
      >
        <h2 className="text-lg leading-snug">
          <a
            href={book.page ?? book.links[0]!.url}
            {...outside}
            className="text-link underline-offset-2 hover:underline"
          >
            <span id={title} data-title>
              {book.title}
            </span>
            <span aria-hidden> ↗</span>
            <NewTab />
          </a>
        </h2>
        {(book.authors.length > 0 || book.year !== null) && (
          <p>{[book.authors.join(", "), book.year].filter(Boolean).join(" · ")}</p>
        )}
        <p className="text-sm text-muted">
          {[sorted.join(", "), book.licence ?? "Licence not stated"].filter(Boolean).join(" · ")}
          {book.rating !== null && (
            <>
              {" · "}
              <span className="whitespace-nowrap">
                <Stars rating={book.rating} />
                {`${book.rating.toFixed(1)} of 5, ${book.reviews} ${book.reviews === 1 ? "review" : "reviews"}`}
              </span>
            </>
          )}
        </p>
        {book.description && <p className="max-w-[75ch] text-sm">{book.description}</p>}
        <div className="mt-auto flex flex-wrap gap-2 pt-1">
          {book.links.map(({ kind, url }) => (
            <a key={kind} href={url} {...outside} aria-describedby={title} className="chip">
              {formatNames[kind]}
              <NewTab />
            </a>
          ))}
        </div>
        <p className="flex flex-wrap items-center justify-between gap-x-4 text-sm text-muted">
          <span>
            From {bookSources[book.source].name}
            {book.alsoIn.length > 0 && `, also in ${book.alsoIn.map((source) => bookSources[source].name).join(" and ")}`}
          </span>
          <a
            href={`${reportAt}${encodeURIComponent(`Book: ${book.id}`)}`}
            {...outside}
            aria-describedby={title}
            className="flex min-h-10 items-center underline"
          >
            Report this book
            <NewTab />
          </a>
        </p>
      </article>
    </li>
  );
}
