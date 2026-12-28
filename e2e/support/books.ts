// Made-up books in place of the file that the refresh writes.
import { createHash } from "node:crypto";
import type { Page } from "@playwright/test";
import type { Book, BookSource } from "../../src/lib/books/types";

/** An id in the form of a real one. */
export const bookIdOf = (title: string, source: BookSource = "otl") =>
  `${source}-${createHash("sha256").update(title).digest("hex").slice(0, 12)}`;

export function book(title: string, rest: Partial<Book> = {}): Book {
  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  return {
    id: bookIdOf(title, rest.source),
    title,
    authors: [],
    year: null,
    topics: ["software"],
    licence: null,
    description: null,
    rating: null,
    reviews: 0,
    links: [{ kind: "online", url: `https://example.com/${slug}` }],
    page: null,
    source: "otl",
    alsoIn: [],
    ...rest,
  };
}

export const shelf: Book[] = [
  book("Data structures", {
    authors: ["Ana Petrović", "John Smith"],
    year: 2021,
    licence: "CC BY-SA",
    description: "Lists, trees and graphs, with exercises.",
    rating: 4.5,
    reviews: 8,
    links: [
      { kind: "pdf", url: "https://example.com/data-structures.pdf" },
      { kind: "ebook", url: "https://example.com/data-structures.epub" },
      { kind: "online", url: "https://example.com/data-structures" },
    ],
    page: "https://open.umn.edu/opentextbooks/textbooks/1",
    alsoIn: ["fpb"],
  }),
  book("Machine learning basics", {
    authors: ["Mira Ilić"],
    year: 2024,
    topics: ["software", "ai"],
    source: "openstax",
    links: [{ kind: "pdf", url: "https://example.com/ml.pdf" }],
    page: "https://openstax.org/details/books/ml",
  }),
  book("Selling software", { year: 2018, topics: ["sales"], rating: 3.8, reviews: 1, licence: "CC BY" }),
];

export const readAt = "2026-12-20T04:00:00.000Z";

export async function serveBooks(page: Page, books: Book[] = shelf) {
  await page.route("**/data/books.json", (route) => route.fulfill({ json: { readAt, books } }));
}
