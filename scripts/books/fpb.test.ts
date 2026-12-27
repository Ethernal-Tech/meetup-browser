import { expect, test } from "vitest";
import { fpbBooks } from "./fpb";
import { bookId } from "./rules";

const file = (...lines: string[]) => Buffer.from(lines.join("\n"));
const read = (...lines: string[]) => fpbBooks([file(...lines)]);
const titles = (...lines: string[]) => read(...lines).map(({ title }) => title);
const url = (name: string) => `https://books.example.org/${name}`;

test("reads the programming lists", () => {
  const subjects = file(
    "### Index",
    "",
    "* [Algorithms](#algorithms)",
    "",
    "### Algorithms & Data Structures",
    "",
    `* [Open Algorithms](${url("oa")}) - Ada Example, Grace Example (HTML) \`(CC\u00a0BY-NC-SA\u00a04.0)\``,
    `* [Think Data](${url("td.pdf")}) – Alan Example *(:construction: in process)*`,
    `    * [Sorting Algorithms](${url("sort")}) (PDF) - Barbara Example (Some other licence)`,
    `* [Graph Algorithms](${url("graph")}) [(PDF)](${url("graph.pdf")})`,
  );
  const langs = file("### Index", "* [Python](#python)", '### <a id="python"></a>Python', `* [Snakes](${url("snakes")}) (CC0)`);
  const books = fpbBooks([subjects, langs]);
  expect(books.map(({ title }) => title)).toEqual([
    "Open Algorithms",
    "Think Data",
    "Sorting Algorithms",
    "Graph Algorithms",
    "Snakes",
  ]);
  expect(books[0]).toStrictEqual({
    id: bookId("fpb", `${url("oa")}\nopen algorithms`),
    title: "Open Algorithms",
    authors: ["Ada Example", "Grace Example"],
    year: null,
    topics: ["software"],
    licence: "CC BY-NC-SA",
    description: null,
    rating: null,
    reviews: 0,
    links: [{ kind: "online", url: url("oa") }],
    page: null,
    source: "fpb",
    alsoIn: [],
  });
  expect(books[1]).toMatchObject({ authors: ["Alan Example"], licence: null, links: [{ kind: "pdf", url: url("td.pdf") }] });
  expect(books[2]).toMatchObject({ authors: ["Barbara Example"], licence: null, links: [{ kind: "pdf", url: url("sort") }] });
  expect(books[3]).toMatchObject({
    authors: [],
    links: [
      { kind: "pdf", url: url("graph.pdf") },
      { kind: "online", url: url("graph") },
    ],
  });
  expect(books[4]).toMatchObject({ licence: "CC0", topics: ["software"] });
});

test("leaves out the lists' other lines", () => {
  const books = read(
    "### Meta-Lists",
    `* [List of Programming Books](${url("meta")})`,
    "### Mathematics",
    `* [College Trigonometry](${url("trigonometry")}) - Carl Example (PDF)`,
    "#### Mathematics For Computer Science",
    `* [Proofs](${url("proofs")})`,
    "### Programming",
    "* [Programming the Archive](https://web.archive.org/web/2020/book)",
    "* [Programming by Script](javascript:alert(1))",
    "* [Programming Relative](/books/a)",
    `* [<img src=x onerror=alert(1)>Programming <b>Safely</b>](${url("safe")}) - <script>Eve</script>`,
    `* [Programming Long](${url("long")}) ${"a".repeat(100_000)}`,
    "- [Programming Dash](https://books.example.org/dash)",
    "Programming [in a sentence](https://books.example.org/sentence)",
    "* [No address]",
    "* [Not closed](https://books.example.org/open",
  );
  expect(books.map(({ title }) => title)).toEqual(["Proofs", "Programming Safely"]);
  expect(books.map(({ title, authors }) => [title, ...authors]).join()).not.toMatch(/<|onerror|script|Meta|Trigonometry/i);
  expect(books.flatMap(({ links }) => links.map((link) => link.url)).join()).not.toMatch(/archive|javascript/i);
  // A page that is no list has no entry, whatever its status said.
  for (const lines of [["<html><body>Not found</body></html>"], ["### Index", "* [C](#c)"], []]) {
    expect(() => read(...lines), lines.join()).toThrow("no entry");
  }
  expect(() => fpbBooks([file("### C", `* [C](${url("c")})`), file("Sorry")])).toThrow("no entry");
});

test("joins a repeated entry", () => {
  const one = `* [Programming Robots](${url("robots")})`;
  const books = fpbBooks([
    file("### Robotics", one, "### Artificial Intelligence", `* [programming ROBOTS](${url("robots")}) - Ada Example (CC BY)`),
    file("### Python", one, `* [Programming Robots](${url("other")})`),
  ]);
  expect(books).toHaveLength(2);
  expect(books[0]).toMatchObject({
    id: bookId("fpb", `${url("robots")}\nprogramming robots`),
    title: "Programming Robots",
    authors: ["Ada Example"],
    licence: "CC BY",
    topics: ["software", "ai", "robotics"],
    links: [{ kind: "online", url: url("robots") }],
  });
  expect(books[1]!.id).not.toBe(books[0]!.id);
});

test("keeps each heading to its section", () => {
  const topicsOf = (...lines: string[]) => read(...lines).map(({ title, topics }) => [title, topics]);
  expect(
    topicsOf(
      "### Python",
      "#### Meta-Lists",
      `* [List](${url("list")})`,
      "#### Machine Learning",
      `* [Trees](${url("trees")})`,
      "### Ruby",
      `* [Gems](${url("gems")})`,
      "#### Meta-Lists",
      `* [List](${url("list")})`,
      "### Go",
      `* [Gophers](${url("gophers")})`,
    ),
  ).toEqual([
    ["Trees", ["software", "ai"]],
    ["Gems", ["software"]],
    ["Gophers", ["software"]],
  ]);
  // A section of the upper level holds its own sections.
  expect(titles("### Meta-Lists", "#### Python", `* [List](${url("list")})`, "### C", `* [Pointers](${url("p")})`)).toEqual([
    "Pointers",
  ]);
});

test("reads an entry with brackets", () => {
  const address = "https://en.example.org/wiki/Scheme_(programming_language)";
  const books = read(
    "### Scheme",
    `* [Programming [with] (Brackets)](${address}) - Ada Example (PDF)`,
    `* [Programming \\[Escaped\\]](${url("e")}) [(PDF)](${url("a_(b).pdf")})`,
  );
  expect(books.map(({ title }) => title)).toEqual(["Programming [with] (Brackets)", "Programming [Escaped]"]);
  expect(books[0]!.links).toEqual([{ kind: "pdf", url: address }]);
  expect(books[1]!.links[0]).toEqual({ kind: "pdf", url: url("a_(b).pdf") });
  // Any mark can be escaped in Markdown, and the backslash is not a part of the title.
  expect(titles("### C", `* [Programming \\& Culture \\| Part 2\\.](${url("m")})`)).toEqual(["Programming & Culture | Part 2."]);
});
