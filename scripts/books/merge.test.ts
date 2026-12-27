import { expect, test } from "vitest";
import type { Book, BookSource } from "../../src/lib/books/types";
import { mergeBooks } from "./merge";
import { bookId } from "./rules";

const book = (source: BookSource, key: string, over: Partial<Book> = {}): Book => ({
  id: bookId(source, key),
  title: "Algorithms",
  authors: ["Ada Example"],
  year: null,
  topics: ["software"],
  licence: null,
  description: null,
  rating: null,
  reviews: 0,
  links: [{ kind: "online", url: `https://${key}.example.org/book` }],
  page: null,
  source,
  alsoIn: [],
  ...over,
});
const merged = (books: Book[], excluded: string[] = []) => mergeBooks(books, new Set(excluded));
const link = (url: string, kind: "pdf" | "ebook" | "online" = "online") => ({ links: [{ kind, url }] });

test("shows a book once", () => {
  const books = [
    book("fpb", "a", { title: "Algorithms, 2e", authors: ["A. Example"] }),
    book("openstax", "b", { title: "ALGORITHMS (Second Edition)", authors: ["Grace Other", "Ada Example"] }),
    book("otl", "c", { title: "Algorithms - 3rd edition" }),
  ];
  const [one, ...rest] = merged(books);
  expect(rest).toEqual([]);
  expect(one).toMatchObject({ id: bookId("otl", "c"), source: "otl", alsoIn: ["openstax", "fpb"] });
  // By a shared link, whatever the authors.
  const shared = link("https://shared.example.org/x");
  expect(merged([book("otl", "a", shared), book("fpb", "b", { authors: ["Bob Other"], ...shared })])).toHaveLength(1);
  // Without authors, by the host.
  const host = [
    book("openstax", "a", link("https://one.example.org/a")),
    book("fpb", "b", { authors: [], ...link("https://one.example.org/b") }),
  ];
  expect(merged(host)).toHaveLength(1);
});

test("keeps different books apart", () => {
  expect(merged([book("otl", "a"), book("fpb", "b", { authors: ["Bob Other"] })])).toHaveLength(2);
  const learning = [
    book("otl", "a", { title: "Machine Learning" }),
    book("fpb", "b", { title: "Machine Learning", authors: [] }),
  ];
  expect(merged(learning)).toHaveLength(2);
  // Neither a suffix, "et al." nor the school of an author is a name.
  for (const [one, two] of [
    ["Ada Example Jr.", "Bob Other Jr."],
    ["Ada Example et al.", "Bob Other et al."],
    ["Ada Example at Sample Technological University", "Stanford University"],
    ["Sample Institute", "Other Institute"],
  ] as const) {
    expect(merged([book("otl", "a", { authors: [one] }), book("fpb", "b", { authors: [two] })]), one).toHaveLength(2);
  }

  // The name before the school counts.
  const school = book("fpb", "b", { authors: ["Ada Example at Sample University"] });
  expect(merged([book("otl", "a"), school])).toHaveLength(1);

  const c = ["C", "C++", "C#"].map((language, i) =>
    book("fpb", String(i), { title: `Programming in ${language}`, authors: [], ...link(`https://a.example.org/${i}`) }),
  );
  // The control: other punctuation does not keep two apart.
  const again = book("fpb", "3", { title: "Programming in C++!", authors: [], ...link("https://a.example.org/3") });
  expect(merged([...c, again])).toHaveLength(3);
  const marks = ["???", "..."].map((title, i) =>
    book("fpb", String(i), { title, authors: [], ...link("https://a.example.org/x") }),
  );
  expect(merged(marks)).toHaveLength(2);
});

test("merges whatever the order", () => {
  const a = book("otl", "a", link("https://one.example.org/a"));
  const b = book("fpb", "b", { authors: [], ...link("https://one.example.org/b") });
  const c = book("openstax", "c", { authors: ["Cy Other"], ...link("https://one.example.org/c") });
  // A matches B, and B matches C, but A does not match C.
  expect(merged([a, c])).toHaveLength(2);
  const orders = [
    [a, b, c],
    [a, c, b],
    [b, a, c],
    [b, c, a],
    [c, a, b],
    [c, b, a],
  ];
  for (const order of orders) expect(merged(order)).toEqual(merged([a, b, c]));
  expect(merged([a, b, c])).toHaveLength(1);
  for (const { id } of [a, b, c]) expect(merged([a, b, c], [id])).toEqual([]);
});

test("takes what the kept book lacks", () => {
  const books = [
    book("fpb", "a", {
      topics: ["ai", "software"],
      licence: "CC0",
      description: "From the list.",
      links: [
        { kind: "online", url: "https://a.example.org/online" },
        { kind: "ebook", url: "https://a.example.org/ebook" },
      ],
    }),
    book("fpb", "b", { licence: "CC BY", ...link("https://a.example.org/pdf", "pdf") }),
    // As a changed cache could hold it.
    book("openstax", "c", { topics: ["security", "software"], description: "All rights reserved." }),
    book("otl", "d", { topics: ["marketing"], rating: 4, reviews: 2, ...link("https://d.example.org/online") }),
  ];
  const shared = books.map((one) => ({ ...one, links: [...one.links, { kind: "pdf" as const, url: "https://s.example.org/" }] }));
  const [one, ...rest] = merged(shared);
  expect(rest).toEqual([]);
  expect(one).toMatchObject({
    id: bookId("otl", "d"),
    rating: 4,
    topics: ["software", "ai", "security", "marketing"],
    // Taken from a book of the lists.
    licence: expect.stringMatching(/^CC/),
    description: "From the list.",
    alsoIn: ["openstax", "fpb"],
  });
  expect(one!.links.map(({ kind }) => kind)).toEqual(["pdf", "ebook", "online"]);
  // What it has of its own stays.
  expect(one!.links[2]).toEqual({ kind: "online", url: "https://d.example.org/online" });

  const own = merged([book("otl", "a", { licence: "CC BY", description: "Own." }), book("otl", "b", { licence: "CC0" })]);
  expect(own).toHaveLength(1);
  expect(own[0]).toMatchObject({ description: "Own.", alsoIn: [] });
  expect(merged([book("openstax", "a", { description: "All rights reserved." })])[0]!.description).toBeNull();

  const apart = merged([book("fpb", "z", { title: "Z" }), book("otl", "y", { title: "Y" }), book("openstax", "x", { title: "X" })]);
  expect(apart.map(({ id }) => id)).toEqual(apart.map(({ id }) => id).sort());
});
