import { expect, test } from "vitest";
import { listBooks, offeredTopics } from "./list";
import { defaultBookQuery, type BookQuery } from "./query";
import type { Book } from "./types";

const book = (title: string, rest: Partial<Book> = {}): Book => ({
  id: `otl-${title}`,
  title,
  authors: [],
  year: null,
  topics: ["software"],
  licence: null,
  description: null,
  rating: null,
  reviews: 0,
  links: [{ kind: "online", url: "https://example.com/book" }],
  page: null,
  source: "otl",
  alsoIn: [],
  ...rest,
});

const books = [
  book("Zeta guide", { rating: 4.5, reviews: 8, year: 2020, authors: ["José Müller"] }),
  book("alpha algorithms", { rating: 4.5, reviews: 20, year: 2018, topics: ["ai"] }),
  book("Bravo", { rating: 4.9, reviews: 1, topics: ["sales"], links: [{ kind: "pdf", url: "https://example.com/b.pdf" }] }),
  book("Čelik basics", { year: 2024, topics: ["ai", "software"], links: [{ kind: "ebook", url: "https://example.com/c.epub" }] }),
  book("Delta", { rating: 4.5, reviews: 8, year: 2020 }),
];

const listed = (query: Partial<BookQuery> = {}, among: Book[] = books) =>
  listBooks(among, { ...defaultBookQuery, ...query }).map(({ title }) => title);

test("lists the books", () => {
  // The best first, then the most reviewed, then by title; what has no rating is last.
  expect(listed()).toEqual(["Bravo", "alpha algorithms", "Delta", "Zeta guide", "Čelik basics"]);
  expect(listed({ sort: "year" })).toEqual(["Čelik basics", "Delta", "Zeta guide", "alpha algorithms", "Bravo"]);
  expect(listed({ sort: "title" })).toEqual(["alpha algorithms", "Bravo", "Čelik basics", "Delta", "Zeta guide"]);

  // Any of the topics, any of the formats, and both.
  expect(listed({ topic: ["ai", "sales"] })).toEqual(["Bravo", "alpha algorithms", "Čelik basics"]);
  expect(listed({ format: ["pdf", "ebook"] })).toEqual(["Bravo", "Čelik basics"]);
  expect(listed({ topic: ["ai"], format: ["pdf", "ebook"] })).toEqual(["Čelik basics"]);

  // Titles and authors, case and accents aside, from the start of a word.
  expect(listed({ text: "CELIK" })).toEqual(["Čelik basics"]);
  expect(listed({ text: "muller jose" })).toEqual(["Zeta guide"]);
  expect(listed({ text: "algo" })).toEqual(["alpha algorithms"]);
  expect(listed({ text: "lgorithms" })).toEqual([]);
});

test("shows only links that may be followed, and no book without one", () => {
  const script = "javascript:alert(1)";
  const among = [
    book("Nowhere", { links: [{ kind: "pdf", url: script }], page: "https://example.com/page" }),
    book("Somewhere", {
      links: [
        { kind: "pdf", url: script },
        { kind: "online", url: "http://example.com/read" },
      ],
      page: script,
    }),
  ];
  expect(listBooks(among, defaultBookQuery)).toEqual([
    { ...among[1], links: [{ kind: "online", url: "http://example.com/read" }], page: null },
  ]);
});

test("offers the topics that some book has, in their groups", () => {
  expect(offeredTopics(books)).toEqual([
    { name: "Technology", topics: ["software", "ai"] },
    { name: "Business", topics: ["sales"] },
  ]);
});
