import { expect, test } from "vitest";
import type { Book, BookSource } from "../../src/lib/books/types";
import { mergeBooks, type Excluded } from "./merge";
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
const merged = (books: Book[], excluded: Excluded[] = []) => mergeBooks(books, new Set(excluded));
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
  const a = book("otl", "a");
  const b = book("fpb", "b", { authors: ["Ada Example", "Cy Other"] });
  const c = book("openstax", "c", { authors: ["Cy Other"] });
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

test("removes a book by its title and author", () => {
  const listing = book("fpb", "a", { title: "Algorithms, 2nd edition", authors: ["A. Example", "Bob Other"] });
  // The title is compared as the merge does it, and one shared last name is enough.
  for (const entry of [{ title: "ALGORITHMS!" }, { title: "Algorithms", author: "Ada Example" }]) {
    expect(merged([listing], [entry]), JSON.stringify(entry)).toEqual([]);
  }
  for (const entry of [{ title: "Algorithm" }, { title: "Algorithms", author: "Cy Unrelated" }]) {
    expect(merged([listing], [entry]), JSON.stringify(entry)).toHaveLength(1);
  }
  // A listing without authors cannot be told apart, so it is removed.
  const bare = book("fpb", "b", { authors: [] });
  expect(merged([bare], [{ title: "Algorithms", author: "Ada Example" }])).toEqual([]);
  // One matching member takes its whole group away.
  const group = [book("otl", "c"), book("fpb", "d", { authors: ["Ada Example", "Dee Second"] })];
  expect(merged(group)).toHaveLength(1);
  expect(merged(group, [{ title: "Algorithms", author: "Dee Second" }])).toEqual([]);
  // A school is named whole.
  const school = book("fpb", "e", { authors: ["Sample University"] });
  expect(merged([school], [{ title: "Algorithms", author: "Sample University" }])).toEqual([]);
  expect(merged([school], [{ title: "Algorithms", author: "Cy Unrelated" }])).toHaveLength(1);
});

test("compares the page of a book as a link", () => {
  const page = "https://openstax.org/details/books/algorithms";
  const pdf = link("https://assets.openstax.org/a.pdf", "pdf");
  const openstax = book("openstax", "a", { page, ...pdf });
  expect(merged([openstax, book("fpb", "b", { authors: ["Bob Other"], ...link(page) })])).toHaveLength(1);
  expect(merged([openstax, book("fpb", "b", { authors: [], ...link(page) })])).toHaveLength(1);
  // The host of the page says nothing: every book of OpenStax has one there.
  const near = book("fpb", "b", { authors: [], ...link("https://openstax.org/elsewhere") });
  expect(merged([openstax, near])).toHaveLength(2);
});

test("lets no book without authors join two", () => {
  const on = (path: string) => link(`https://one.example.org/${path}`);
  const a = book("otl", "a", on("a"));
  const c = book("openstax", "c", { authors: ["Cy Other"], ...on("c") });
  const b = book("fpb", "b", { authors: [], ...on("b") });
  for (const order of [
    [a, b, c],
    [b, a, c],
    [c, a, b],
  ]) {
    expect(merged(order)).toHaveLength(3);
    expect(merged(order)).toEqual(merged([a, b, c]));
  }
  expect(merged([a, b, c], [b.id]).map(({ id }) => id).sort()).toEqual([a.id, c.id].sort());
  // With one book to join it does.
  expect(merged([a, b])).toHaveLength(1);
  // Those without authors are one among themselves also where they join none.
  const d = book("fpb", "d", { authors: [], ...on("d") });
  expect(merged([a, b, c, d])).toHaveLength(3);
});

test("compares the names of groups of people whole", () => {
  const by = (source: BookSource, key: string, author: string) => book(source, key, { authors: [author] });
  for (const word of ["contributors", "Foundation", "Community", "Team", "Press", "Project", "Documentation"]) {
    const one = by("otl", "a", `Sample ${word}`);
    expect(merged([one, by("fpb", "b", `Other ${word}`)]), word).toHaveLength(2);
    expect(merged([one, by("fpb", "b", `SAMPLE ${word}.`)]), word).toHaveLength(1);
  }
  // Those who are not named are no author.
  const others = (name: string) => `${name} and contributors`;
  expect(merged([by("otl", "a", others("Ada Example")), by("fpb", "b", others("Bob Other"))])).toHaveLength(2);
  expect(merged([by("otl", "a", others("Ada Example")), by("fpb", "b", "Ada Example")])).toHaveLength(1);
  expect(merged([by("otl", "a", "contributors"), by("fpb", "b", "contributors")])).toHaveLength(2);
});

test("merges a hostile list fast", { timeout: 300_000 }, () => {
  const names = (i: number) => Array.from({ length: 20 }, (_, n) => `Author Name${i}x${n}`);
  const books = Array.from({ length: 5000 }, (_, i) => book("fpb", `k${i}`, { authors: i % 2 ? names(i) : [] }));
  const start = performance.now();
  // Half have authors and stay apart. The others, each on its own host, stay apart too.
  expect(merged(books)).toHaveLength(5000);
  expect(performance.now() - start).toBeLessThan(5000);
  // No more than 20 names of a book count.
  const long = book("otl", "a", { authors: [...names(0), "Zed Last"] });
  expect(merged([long, book("fpb", "b", { authors: ["Zed Last"] })])).toHaveLength(2);
});

test("finds the person when a book is removed", () => {
  const by = (author: string) => [book("fpb", "a", { authors: [author] })];
  const entry = (author: string) => [{ title: "Algorithms", author }];
  for (const [named, asked] of [
    ["Ada Example and Sample University", "Ada Example"],
    ["Ada Example", "Ada Example and Sample University"],
    ["Ada Example & Sample Team", "Ada Example"],
    ["William H. Press", "W. H. Press"],
    ["Ada Example at Sample University", "A. Example"],
  ] as const) {
    expect(merged(by(named), entry(asked)), `${named} / ${asked}`).toEqual([]);
  }
  // Those who are not named are still nobody.
  expect(merged(by("Ada Example and contributors"), entry("Bob Other and contributors"))).toHaveLength(1);
  // The merge keeps the narrow names.
  for (const [one, two] of [
    ["Ada Example and Sample University", "Bob Other and Sample University"],
    ["William H. Press", "Sample Press"],
  ] as const) {
    expect(merged([book("otl", "a", { authors: [one] }), book("fpb", "b", { authors: [two] })]), one).toHaveLength(2);
  }
});

test("joins a book without authors by address before host", () => {
  const on = (path: string) => link(`https://one.example.org/${path}`);
  const a = book("otl", "a", on("a"));
  const c = book("openstax", "c", { authors: ["Cy Other"], ...on("c") });
  const b = book("fpb", "b", { authors: [], ...on("a") });
  const result = merged([a, b, c]);
  expect(result).toHaveLength(2);
  expect(result.find(({ id }) => id === a.id)!.alsoIn).toEqual(["fpb"]);
  expect(merged([c, b, a])).toEqual(result);
});
