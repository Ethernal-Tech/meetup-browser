import { expect, test } from "vitest";
import { openstaxBook, openstaxIds } from "./openstax";
import { bookId } from "./rules";

const now = new Date("2026-12-27T00:00:00Z");
const json = (value: unknown) => Buffer.from(JSON.stringify(value));

/** The page of one book, in the shape of the source. */
const page = (over: Record<string, unknown> = {}) => ({
  title: "Introduction to Computer Science",
  publish_date: "2024-11-13",
  license_url: "https://creativecommons.org/licenses/by-nc-sa/4.0/",
  authors: [{ value: { name: "Ada Example" } }, { value: { name: "Grace Example" } }],
  book_subjects: [{ subject_name: "Computer Science" }],
  pdf_url: "https://assets.openstax.org/oscms-prodcms/media/documents/x.pdf",
  webview_rex_link: "https://openstax.org/books/x/pages/1-introduction",
  meta: { locale: "en", slug: "x" },
  description: "<p>All rights reserved.</p>",
  cover_url: "https://assets.openstax.org/x.svg",
  ...over,
});
const read = (over: Record<string, unknown> = {}) => openstaxBook(json(page(over)), 7, now);

test("reads an OpenStax book", () => {
  const list = { books: [{ id: 7, slug: "books/x", title: "X", book_state: "live" }] };
  expect(openstaxIds(json(list))).toEqual([7]);
  expect(read()).toStrictEqual({
    id: bookId("openstax", "7"),
    title: "Introduction to Computer Science",
    authors: ["Ada Example", "Grace Example"],
    year: 2024,
    topics: ["software"],
    licence: "CC BY-NC-SA",
    description: null,
    rating: null,
    reviews: 0,
    links: [
      { kind: "pdf", url: "https://assets.openstax.org/oscms-prodcms/media/documents/x.pdf" },
      { kind: "online", url: "https://openstax.org/books/x/pages/1-introduction" },
    ],
    page: "https://openstax.org/details/books/x",
    source: "openstax",
    alsoIn: [],
  });
});

test("takes only what OpenStax offers", () => {
  const live = (id: unknown, state = "live") => ({ id, book_state: state });
  const list = { books: [live(1, "retired"), live("../x"), live(1.5), live(-2), live(3), live(3), null, live(4, "coming_soon")] };
  expect(openstaxIds(json(list))).toEqual([3]);
  const many = { books: Array.from({ length: 250 }, (_, i) => live(i + 1)) };
  expect(openstaxIds(json(many))).toHaveLength(200);

  expect(read({ meta: { locale: "es", slug: "x" } })).toBeNull();
  expect(read({ book_subjects: [{ subject_name: "Math" }], title: "Calculus" })).toBeNull();
  const online = [{ kind: "online", url: "https://openstax.org/books/x/pages/1-introduction" }];
  for (const pdf of [
    "https://elsewhere.example.org/x.pdf",
    "https://assets.openstax.org.example.org/x.pdf",
    "https://someone:secret@assets.openstax.org/x.pdf",
    "javascript:alert(1)",
    7,
  ]) {
    expect(read({ pdf_url: pdf })!.links, String(pdf)).toEqual(online);
  }
  expect(read({ webview_rex_link: "https://openstax.org.example.org/x" })!.links.map(({ kind }) => kind)).toEqual(["pdf"]);
  expect(read({ pdf_url: null, webview_rex_link: "" })).toBeNull();
  for (const slug of ["../x", "books/x", "X", "a b", "", 7, undefined]) {
    expect(read({ meta: { locale: "en", slug } })!.page, String(slug)).toBeNull();
  }

  const dirty = read({
    title: "<img src=x onerror=alert(1)>Computer\u200b &amp; &lt;script&gt;Science",
    authors: [{ value: { name: "<b>Ada</b>\u202e Example" } }, { value: {} }, null, "Grace"],
  })!;
  expect(dirty.title).toBe("Computer & Science");
  expect(dirty.authors).toEqual(["Ada Example"]);
  const authors = Array.from({ length: 12 }, (_, i) => ({ value: { name: `Author ${i}` } }));
  expect(read({ authors })!.authors).toHaveLength(10);

  // Another shape is a failure, not a book to pass over.
  for (const body of ["<html>", "null", "[]", "{}", JSON.stringify({ title: "A" })]) {
    expect(() => openstaxBook(Buffer.from(body), 7, now), body).toThrow();
  }
  for (const body of ["<html>", "null", "{}", JSON.stringify({ books: {} }), JSON.stringify({ books: [live(1, "retired")] })]) {
    expect(() => openstaxIds(Buffer.from(body)), body).toThrow();
  }
});

test("reads an OpenStax year and licence", () => {
  expect(read({ publish_date: "2021-03-10" })!.year).toBe(2021);
  for (const date of ["", "soon", "10-03-2021", null, 2021]) {
    expect(read({ publish_date: date })!.year, String(date)).toBeNull();
  }
  const licence = (url: unknown) => read({ license_url: url })!.licence;
  expect(licence("https://creativecommons.org/licenses/by/4.0/")).toBe("CC BY");
  expect(licence("https://creativecommons.org/licenses/by-nc-nd/3.0/")).toBe("CC BY-NC-ND");
  // The address is only read for the name, never linked, so the old form counts too.
  expect(licence("http://creativecommons.org/licenses/by-sa/4.0/")).toBe("CC BY-SA");
  for (const url of [
    "https://example.org/licenses/by/4.0/",
    "https://creativecommons.org.example.org/licenses/by/4.0/",
    "https://creativecommons.org/licenses/",
    "https://creativecommons.org/licenses/mine/4.0/",
    "https://creativecommons.org/publicdomain/by/4.0/",
    "ftp://creativecommons.org/licenses/by/4.0/",
    "CC BY",
    null,
  ]) {
    expect(licence(url), String(url)).toBeNull();
  }
});
