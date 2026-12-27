import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { expect, test } from "vitest";
import { otlBooks } from "./otl";
import { bookId } from "./rules";
import { readOtl } from "./store";

const now = new Date("2026-12-27T10:00:00Z");

/** Made up, in the shape of the library's JSON. */
const raw = (over: Record<string, unknown> = {}) => ({
  id: 7,
  title: "Principles of Marketing",
  copyright_year: 2020,
  license: "Attribution-NonCommercial-ShareAlike",
  language: "eng",
  description: "<p>How markets <em>work</em> &amp; why.</p>",
  contributors: [
    { contribution: "Author", first_name: "Ada", middle_name: "B.", last_name: "Example", background_text: "A biography" },
    { contribution: "Editor", first_name: "Ed", middle_name: null, last_name: "Itor" },
  ],
  subjects: [{ name: "Marketing" }],
  formats: [
    { type: "Online", url: "https://books.example.org/marketing" },
    { type: "PDF", url: "https://books.example.org/marketing.pdf" },
    { type: "eBook", url: "https://books.example.org/marketing.epub" },
    { type: "Hardcopy", url: "https://shop.example.org/marketing" },
  ],
  rating: "4.5",
  textbook_reviews_count: 3,
  reviews: [{ first_name: "Rev", comments: "A review" }],
  url: "https://open.umn.edu/opentextbooks/textbooks/principles-of-marketing",
  ...over,
});
const page = (data: unknown, total: unknown = 1) => Buffer.from(JSON.stringify({ data, links: { total_pages: total, total_count: 1 } }));
const one = (over: Record<string, unknown> = {}) => otlBooks(page([raw(over)]), now).books[0]!;

test("reads a book of a page", () => {
  expect(otlBooks(page([raw()], 207), now)).toStrictEqual({
    pages: 207,
    books: [
      {
        id: bookId("otl", "7"),
        title: "Principles of Marketing",
        authors: ["Ada B. Example"],
        year: 2020,
        topics: ["marketing"],
        licence: "CC BY-NC-SA",
        description: "How markets work & why.",
        rating: 4.5,
        reviews: 3,
        links: [
          { kind: "pdf", url: "https://books.example.org/marketing.pdf" },
          { kind: "ebook", url: "https://books.example.org/marketing.epub" },
          { kind: "online", url: "https://books.example.org/marketing" },
        ],
        page: "https://open.umn.edu/opentextbooks/textbooks/principles-of-marketing",
        source: "otl",
        alsoIn: [],
      },
    ],
  });
});

test("leaves out what may not be shown", () => {
  const linked = (url: string) => [{ type: "PDF", url }];
  const left = [
    raw({ language: "spa" }),
    raw({ subjects: [{ name: "Nursing" }], title: "Nursing Care" }),
    raw({ formats: [] }),
    raw({ formats: linked("javascript:alert(1)") }),
    raw({ formats: linked("https://web.archive.org/web/1/https://a.dev/b.pdf") }),
    raw({ title: "" }),
    raw({ id: null }),
    null,
    "a book",
  ];
  expect(otlBooks(page(left), now).books).toEqual([]);
  const book = one({
    title: "<b>Marketing</b> &amp; Sales &lt;script&gt;alert(1)&lt;/script&gt;",
    rating: "abc",
    url: "https://elsewhere.example.org/x",
  });
  expect(book.title).toBe("Marketing & Sales alert(1)");
  expect(book.rating).toBeNull();
  expect(book.page).toBeNull();
  expect(one({ textbook_reviews_count: 0 }).rating).toBeNull();
  expect(one({ textbook_reviews_count: 1.5 }).reviews).toBe(0);
});

test("refuses a page of another shape", async () => {
  const bodies = [
    Buffer.from("<html>"),
    Buffer.from("null"),
    page({}),
    page(undefined),
    Buffer.from(JSON.stringify({ data: [] })),
    Buffer.from(JSON.stringify({ data: [], links: {} })),
    page([], 0),
    page([], 1.5),
    page([], "3"),
  ];
  for (const body of bodies) expect(() => otlBooks(body, now), body.toString()).toThrow();

  const folder = await mkdtemp(path.join(os.tmpdir(), "books-"));
  try {
    const file = path.join(folder, "otl.json");
    const books = [{ ...one(), seen: 1 }];
    await writeFile(file, JSON.stringify({ page: 1, round: 1, failures: 0, askedAt: null, readAt: null, pages: null, passed: false, before: 1, books }));
    await readOtl(folder, async () => page({}), { limit: 1, now: () => now.getTime(), wait: async () => {} });
    expect(JSON.parse(await readFile(file, "utf8"))).toMatchObject({ page: 1, failures: 1, books });
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});

test("takes the first kept link of each kind", () => {
  const book = one({
    formats: [
      { type: "PDF", url: "https://archive.org/a.pdf" },
      { type: "PDF", url: "https://a.dev/second.pdf" },
      { type: "PDF", url: "https://a.dev/third.pdf" },
      { type: "eBook", url: "https://a.dev/first.epub" },
      { type: "eBook", url: "https://a.dev/second.epub" },
      { type: "toString", url: "https://a.dev/x" },
      null,
    ],
  });
  expect(book.links).toEqual([
    { kind: "pdf", url: "https://a.dev/second.pdf" },
    { kind: "ebook", url: "https://a.dev/first.epub" },
  ]);
});

test("cleans authors and numbers", () => {
  const author = (first_name: unknown, middle_name: unknown = null, last_name: unknown = "Writer") => ({
    contribution: "Author",
    first_name,
    middle_name,
    last_name,
  });
  const contributors = [
    author("<i>Ann</i>"),
    author("Bo\u200b\u202e  "),
    author(null, null, null),
    ...Array.from({ length: 9 }, (_, i) => author(`N${i}`)),
  ];
  const { authors } = one({ contributors });
  expect(authors).toHaveLength(10);
  expect(authors.slice(0, 3)).toEqual(["Ann Writer", "Bo Writer", "N0 Writer"]);
  expect(one({ rating: "" }).rating).toBeNull();
  expect(one({ rating: null }).rating).toBeNull();
  expect(one({ rating: "5.1" }).rating).toBeNull();
  expect(one({ rating: "0" }).rating).toBe(0);
  expect(one({ copyright_year: 1899 }).year).toBeNull();
  expect(one({ copyright_year: 2028 }).year).toBeNull();
  expect(one({ copyright_year: 2027 }).year).toBe(2027);
  expect(one({ copyright_year: 1900 }).year).toBe(1900);
});

test("refuses a page over the limits", () => {
  const rows = (count: number) => Array.from({ length: count }, (_, i) => raw({ id: i + 1 }));
  expect(otlBooks(page(rows(50), 1000), now)).toMatchObject({ pages: 1000, books: { length: 50 } });
  expect(() => otlBooks(page(rows(51)), now)).toThrow("more than 50 rows");
  expect(() => otlBooks(page([], 1001), now)).toThrow("more than 1000 pages");
});
