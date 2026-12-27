// The books of OpenStax: the list of its CMS and the page of each live book. Its other text and its
// covers are all rights reserved, so no description and no cover is taken. See docs/sources.md.
import type { Book } from "../../src/lib/books/types";
import type { Get } from "../get";
import { bookId, linksOf, objects, textOf, topicsOfBook, yearOf } from "./rules";

const api = "https://openstax.org/apps/cms/api/v2/pages/";
/** Where `/apps/cms/api/books/?format=json` redirects to. A redirect is not followed. */
const list = `${api}30/`;
const mostBooks = 200;
const mostAuthors = 10;
const licences = ["by", "by-sa", "by-nc", "by-nc-sa", "by-nd", "by-nc-nd"];

/** The ids of the live books. Throws when the list has another shape or names none. */
export function openstaxIds(body: Buffer): number[] {
  const answer = JSON.parse(body.toString()) as { books?: unknown } | null;
  if (!Array.isArray(answer?.books)) throw new Error("the list has another shape");
  const ids = objects(answer.books)
    .filter(({ book_state }) => book_state === "live")
    .map(({ id }) => id)
    // It becomes a part of an address.
    .filter((id): id is number => Number.isSafeInteger(id) && (id as number) > 0);
  if (ids.length === 0) throw new Error("the list has no live book");
  return [...new Set(ids)].slice(0, mostBooks);
}

/** `CC BY` and the like, of the address of a Creative Commons licence, which is never linked. */
function licenceOf(value: unknown): string | null {
  const url = typeof value === "string" ? URL.parse(value) : null;
  if (!url || !/^https?:$/.test(url.protocol) || url.hostname !== "creativecommons.org") return null;
  const [, kind, code = ""] = url.pathname.split("/");
  return kind === "licenses" && licences.includes(code) ? `CC ${code.toUpperCase()}` : null;
}

/** The address, when it is on this host. */
const on = (host: string, value: unknown) =>
  typeof value === "string" && URL.parse(value)?.hostname === host ? value : null;

/** The book of a page, or `null` for one that is not taken. Throws when the page has another shape. */
export function openstaxBook(body: Buffer, id: number, now: Date): Book | null {
  const page = JSON.parse(body.toString()) as Record<string, unknown> | null;
  const meta = page?.meta as Record<string, unknown> | null | undefined;
  if (typeof page?.title !== "string" || typeof meta !== "object" || meta === null) {
    throw new Error("the page of a book has another shape");
  }
  const title = textOf(page.title);
  if (meta.locale !== "en" || !title) return null;
  const subjects = objects(page.book_subjects)
    .map(({ subject_name }) => subject_name)
    .filter((name) => typeof name === "string");
  const topics = topicsOfBook(subjects, title);
  const links = linksOf([
    { kind: "pdf", url: on("assets.openstax.org", page.pdf_url) },
    { kind: "online", url: on("openstax.org", page.webview_rex_link) },
  ]);
  if (topics.length === 0 || links.length === 0) return null;
  const authors = objects(page.authors)
    .map(({ value }) => textOf((value as { name?: unknown } | null | undefined)?.name))
    .filter((author) => author !== null)
    .slice(0, mostAuthors);
  const { slug } = meta;
  return {
    id: bookId("openstax", String(id)),
    title,
    authors,
    year: typeof page.publish_date === "string" ? yearOf(page.publish_date.slice(0, 4), now) : null,
    topics,
    licence: licenceOf(page.license_url),
    description: null,
    rating: null,
    reviews: 0,
    links,
    page: typeof slug === "string" && /^[a-z0-9-]+$/.test(slug) ? `https://openstax.org/details/books/${slug}` : null,
    source: "openstax",
    alsoIn: [],
  };
}

/** All of its books on our topics. One page that cannot be read fails the whole read. */
export async function readOpenstax(get: Get, now: () => number): Promise<Book[]> {
  const books: Book[] = [];
  for (const id of openstaxIds(await get(list))) {
    const book = openstaxBook(await get(`${api}${id}/`), id, new Date(now()));
    if (book) books.push(book);
  }
  return books;
}
