// One page of the JSON of the Open Textbook Library. It is written by others: nothing is taken as it is.
// Its reviews and the biographies of authors are never read. See docs/sources.md.
import type { Book } from "../../src/lib/books/types";
import { plainText } from "../../src/lib/sources/gather";
import { cleaned } from "../details";
import { bookId, licenceName, linksOf, pageOf, scoreOf, topicsOfBook, yearOf } from "./rules";

const mostAuthors = 10;
/** A page of the library has 10 rows, and it has about 200 pages. Far more is not to be believed. */
const mostRows = 50;
const mostPages = 1000;
const kinds = new Map<unknown, string>([
  ["PDF", "pdf"],
  ["eBook", "ebook"],
  ["Online", "online"],
]);

/** A value of the source as it may be published: plain, visible and short, or `null`. */
const textOf = (value: unknown) => (typeof value === "string" ? cleaned(plainText(value)) : null);

/** The objects of a list; anything else is left out. */
const objects = (value: unknown) =>
  (Array.isArray(value) ? value : []).filter(
    (one): one is Record<string, unknown> => typeof one === "object" && one !== null,
  );

/** The book of a row, or `null` for one that is not taken. */
function bookOf(row: Record<string, unknown>, now: Date): Book | null {
  const title = textOf(row.title);
  if (row.language !== "eng" || !Number.isSafeInteger(row.id) || !title) return null;
  const subjects = objects(row.subjects)
    .map(({ name }) => name)
    .filter((name) => typeof name === "string");
  const topics = topicsOfBook(subjects, title);
  const links = linksOf(objects(row.formats).map(({ type, url }) => ({ kind: kinds.get(type), url })));
  if (topics.length === 0 || links.length === 0) return null;
  const authors = objects(row.contributors)
    .filter(({ contribution }) => contribution === "Author")
    .map(({ first_name, middle_name, last_name }) =>
      textOf([first_name, middle_name, last_name].filter((part) => typeof part === "string").join(" ")),
    )
    .filter((author) => author !== null)
    .slice(0, mostAuthors);
  return {
    id: bookId("otl", String(row.id)),
    title,
    authors,
    year: yearOf(row.copyright_year, now),
    topics,
    licence: licenceName(row.license),
    description: textOf(row.description),
    ...scoreOf(row.rating, row.textbook_reviews_count),
    links,
    page: pageOf(row.url, "otl"),
    source: "otl",
    alsoIn: [],
  };
}

/** The books of a page and the number of pages. Throws when the answer has another shape. */
export function otlBooks(body: Buffer, now: Date = new Date()): { books: Book[]; pages: number } {
  const answer = JSON.parse(body.toString()) as { data?: unknown; links?: { total_pages?: unknown } } | null;
  const pages = answer?.links?.total_pages;
  if (!Array.isArray(answer?.data) || typeof pages !== "number" || !Number.isSafeInteger(pages) || pages < 1) {
    throw new Error("the page has another shape");
  }
  if (answer.data.length > mostRows) throw new Error(`the page has more than ${mostRows} rows`);
  if (pages > mostPages) throw new Error(`the library says it has more than ${mostPages} pages`);
  const books = objects(answer.data)
    .map((row) => bookOf(row, now))
    .filter((book) => book !== null);
  return { books, pages };
}
