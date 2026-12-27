import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import type { Book } from "../../src/lib/books/types";
import { bookId } from "./rules";
import { allBooks, pageLimit, readOtl, staleSources, writeBooks } from "./store";

const start = Date.parse("2026-12-27T00:00:00Z");
const day = 86_400_000;
const minute = 60_000;

let root: string;
let folder: string;
let time: number;
let waits: number[];
beforeEach(async () => {
  root = await mkdtemp(path.join(os.tmpdir(), "books-"));
  folder = path.join(root, ".books");
  time = start;
  waits = [];
});
afterEach(() => rm(root, { recursive: true, force: true }));

const clock = {
  now: () => time,
  wait: async (ms: number) => {
    waits.push(ms);
    time += ms;
  },
};

const raw = (id: number) => ({
  id,
  title: `Marketing ${id}`,
  language: "eng",
  subjects: [{ name: "Marketing" }],
  formats: [{ type: "PDF", url: `https://books.example.org/${id}.pdf` }],
});

/** A made-up library. `books` are the ids of a page, `fail` the body of a page that cannot be read. */
function library({
  total = 30,
  books = (page: number) => [page],
  fail = () => undefined as string | undefined,
  takes = 0,
}: {
  total?: number | (() => number);
  books?: (page: number) => number[];
  fail?: (page: number) => string | undefined;
  takes?: number;
} = {}) {
  const asked: number[] = [];
  const at: number[] = [];
  const addresses: string[] = [];
  const get = async (url: string) => {
    const page = Number(new URL(url).searchParams.get("page"));
    addresses.push(url);
    asked.push(page);
    at.push(time);
    time += takes;
    const failed = fail(page);
    if (failed !== undefined) return Buffer.from(failed);
    const pages = typeof total === "number" ? total : total();
    return Buffer.from(JSON.stringify({ data: books(page).map(raw), links: { total_pages: pages } }));
  };
  return { get, asked, at, addresses };
}

const run = (site: ReturnType<typeof library>, limit = 25) => readOtl(folder, site.get, { limit, ...clock });
/** The next day. */
const later = () => void (time += day);

const memory = async () => JSON.parse(await readFile(path.join(folder, "otl.json"), "utf8"));
const ids = async () => ((await memory()).books as Book[]).map(({ id }) => id);
const id = (n: number) => bookId("otl", String(n));

async function put(name: string, content: unknown) {
  await mkdir(folder, { recursive: true });
  await writeFile(path.join(folder, name), typeof content === "string" ? content : JSON.stringify(content));
}
const state = (over: Record<string, unknown> = {}) => ({
  page: 1,
  round: 1,
  failures: 0,
  askedAt: null,
  readAt: null,
  pages: null,
  passed: false,
  before: 0,
  books: [],
  ...over,
});
const kept = (n: number, over: Record<string, unknown> = {}) => ({
  id: id(n),
  title: `Marketing ${n}`,
  authors: ["Ada Example"],
  year: 2020,
  topics: ["marketing"],
  licence: "CC BY",
  description: "About markets.",
  rating: 4,
  reviews: 2,
  links: [{ kind: "pdf", url: `https://books.example.org/${n}.pdf` }],
  page: `https://open.umn.edu/opentextbooks/textbooks/${n}`,
  source: "otl",
  alsoIn: [],
  seen: 1,
  ...over,
});

const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

test("reads a round in parts", async () => {
  let missing: number[] = [];
  const site = library({ books: (page) => [page].filter((n) => !missing.includes(n)) });
  const round = async () => {
    for (let i = 0; i < 2; i += 1) {
      await run(site);
      later();
    }
  };
  await run(site);
  expect(site.asked).toEqual(range(1, 25));
  expect(site.at[1]! - site.at[0]!).toBe(120_000);
  later();
  await run(site);
  expect(site.asked).toEqual(range(1, 30));
  expect(await memory()).toMatchObject({ page: 1, round: 2 });
  expect(await ids()).toHaveLength(30);

  later();
  missing = [3, 5];
  await round();
  expect(await ids()).toContain(id(3));
  missing = [3];
  await round();
  expect(await ids()).not.toContain(id(3));
  expect(await ids()).toContain(id(5));
  expect(await ids()).toHaveLength(29);

  const before = site.asked.length;
  await run(site, pageLimit("0"));
  expect(site.asked).toHaveLength(before);
});

test("keeps books when pages fail", async () => {
  let broken = false;
  let gone = false;
  const site = library({
    total: 5,
    books: (page) => (page === 1 && !gone ? [1, 100] : [page]),
    fail: (page) => (broken && page === 3 ? "no" : undefined),
  });
  const next = async () => {
    later();
    const from = site.asked.length;
    const { problems } = await run(site);
    return { asked: site.asked.slice(from), problems };
  };
  await next();
  gone = true;
  await next();
  broken = true;
  for (const first of [[1, 2, 3], [3], [3]]) {
    const { asked, problems } = await next();
    expect(asked).toEqual(first);
    expect(problems.join()).toContain("page 3 failed");
  }
  const { asked, problems } = await next();
  expect(asked).toEqual([4, 5]);
  expect(problems.join()).toContain("page 3 is passed over");
  expect(await memory()).toMatchObject({ page: 1, round: 4 });
  expect(await ids()).toContain(id(100));
  expect(await ids()).toContain(id(3));
});

test("waits for the last run", async () => {
  const site = library();
  await run(site, 1);
  await run(site, 1);
  expect(site.asked).toEqual([1, 2]);
  expect(site.at[1]! - site.at[0]!).toBe(120_000);
});

test("reads the page limit strictly", async () => {
  for (const value of [undefined, "", " ", "-1", "1.5", "26", "abc"]) expect(pageLimit(value), String(value)).toBe(25);
  expect(pageLimit("25")).toBe(25);
  expect(pageLimit("3")).toBe(3);
  expect(pageLimit("0")).toBe(0);
  for (const [value, pages] of [[undefined, 25], ["3", 3], ["0", 0]] as const) {
    const site = library({ total: 100 });
    await run(site, pageLimit(value));
    expect(site.asked).toHaveLength(pages);
  }
});

test("stops asking after 55 minutes", async () => {
  const site = library({ takes: 10 * minute });
  await run(site);
  expect(site.asked).toEqual(range(1, 5));
  expect(site.at.at(-1)! - start).toBeLessThanOrEqual(55 * minute);
  later();
  await run(site, 1);
  expect(site.asked.at(-1)).toBe(6);
});

test("never waits longer than the pause", async () => {
  for (const askedAt of [start + day, "yesterday", { at: 1 }]) {
    await put("otl.json", state({ askedAt }));
    time = start;
    waits = [];
    const site = library();
    await run(site, 1);
    expect(site.asked).toEqual([1]);
    expect(waits).toEqual([120_000]);
  }
});

test("says when the memory is unreadable", async () => {
  const broken = ["{", "null", "[]", state({ page: -1 }), state({ page: 1.5 }), state({ page: "2" }), state({ books: {} })];
  for (const content of broken) {
    await put("otl.json", content);
    const site = library();
    const { problems } = await run(site, 1);
    expect(site.addresses, JSON.stringify(content)).toEqual(["https://open.umn.edu/opentextbooks/textbooks.json?page=1"]);
    expect(problems.join()).toContain("remembered books are lost");
  }
  expect(await memory()).toMatchObject({ page: 2, round: 1 });
});

test("ends a round that shrank", async () => {
  let total = 30;
  const shrunk = library({ total: () => total });
  await run(shrunk);
  total = 20;
  later();
  await run(shrunk);
  expect(shrunk.asked).toEqual(range(1, 26));
  expect(await memory()).toMatchObject({ page: 1, round: 2 });
  later();
  await run(shrunk, 1);
  expect(shrunk.asked.at(-1)).toBe(1);

  await rm(folder, { recursive: true });
  const last = library({ total: 2, fail: (page) => (page === 2 ? "no" : undefined) });
  for (let i = 0; i < 3; i += 1) {
    later();
    await run(last);
  }
  expect(await memory()).toMatchObject({ page: 2, round: 1 });
  later();
  await run(last);
  expect(last.asked).toEqual([1, 2, 2, 2]);
  expect(await memory()).toMatchObject({ page: 1, round: 2 });
  later();
  await run(last, 1);
  expect(last.asked.at(-1)).toBe(1);
});

test("quotes what a failed page said", async () => {
  const site = library({ fail: () => "::stop-commands::x\n##[error]" });
  const { problems } = await run(site);
  // After the warning that there was no memory.
  expect(problems).toHaveLength(2);
  const failed = problems[1]!;
  expect(failed).not.toContain("\n");
  expect(failed).not.toContain("##[");
  // The message of the parser, which holds what the source sent, is one quoted text at the end.
  expect(failed).toMatch(/^otl: page 1 failed: ".*::stop-com.*"$/);
  expect(() => JSON.parse(failed.slice(failed.indexOf('"')))).not.toThrow();
});

test("counts failures of one page only", async () => {
  let failing = 2;
  const site = library({ total: 2, fail: (page) => (page === 2 && failing-- > 0 ? "no" : undefined) });
  for (let i = 0; i < 3; i += 1) {
    later();
    await run(site);
  }
  expect(await memory()).toMatchObject({ round: 2, failures: 0 });
  failing = 1;
  later();
  await run(site);
  later();
  const from = site.asked.length;
  const { problems } = await run(site);
  expect(site.asked.slice(from)).toEqual([2]);
  expect(problems.join()).not.toContain("passed over");
});

test("warns of a source never read", async () => {
  const site = library({ fail: () => "no" });
  await run(site);
  expect((await staleSources(folder, new Date(time))).join()).toContain("otl: never read");
  await put("openstax.json", { readAt: null, books: [{ ...kept(1), id: bookId("openstax", "1"), source: "openstax" }] });
  await writeFile(excludedFile(), "[]");
  const target = path.join(root, "books.json");
  const problems = await writeBooks(folder, excludedFile(), target, new Date(time));
  expect(problems.join()).toContain("never read");
  await expect(readFile(target, "utf8")).rejects.toThrow("ENOENT");
});

const missing = Symbol("no file");
const excludedFile = () => path.join(root, "library-excluded.json");
/** `writeBooks` with this list of excluded books. A string is the file as it is. */
const written = async (excluded: unknown = [], now = new Date(start)) => {
  const list = excludedFile();
  await rm(list, { force: true });
  if (excluded !== missing) await writeFile(list, typeof excluded === "string" ? excluded : JSON.stringify(excluded));
  const target = path.join(root, "public/data/books.json");
  const problems = await writeBooks(folder, list, target, now);
  const text = await readFile(target, "utf8").catch(() => null);
  return { problems, list: text === null ? null : (JSON.parse(text) as { readAt: string; books: Book[] }) };
};
const readAt = new Date(start - day).toISOString();

test("never fails the events", async () => {
  expect(await written()).toEqual({ problems: [], list: null });
  await put("otl.json", "{");
  const broken = await written();
  expect(broken.list).toBeNull();
  expect(broken.problems.join()).toContain("otl.json cannot be read");
  await put("otl.json", state({ readAt, books: [kept(1), kept(2)] }));
  expect((await written([id(1)])).list!.books.map((book) => book.id)).toEqual([id(2)]);
  // A target that cannot be written is a problem, not an error.
  await writeFile(path.join(root, "file"), "");
  const problems = await writeBooks(folder, excludedFile(), path.join(root, "file/books.json"), new Date(start));
  expect(problems.join()).toContain("books.json is not written");
});

test("is not emptied by an odd answer", async () => {
  await put("otl.json", state({ round: 2, readAt, before: 300, books: range(1, 300).map((n) => kept(n)) }));
  const site = library({ total: 1, books: () => [1] });
  for (let i = 0; i < 2; i += 1) {
    const { problems } = await run(site);
    expect(problems.join()).toContain("saw only 1 of 300 remembered books, so none are dropped");
    later();
  }
  expect(await ids()).toHaveLength(300);
  expect(await memory()).toMatchObject({ round: 4 });
});

test("checks what it remembered", async () => {
  const pdf = (url: string) => [{ kind: "pdf", url }];
  await put(
    "otl.json",
    state({
      readAt,
      books: [
        kept(1),
        kept(1, { title: "Again" }),
        kept(2, { links: pdf("https://archive.org/b.pdf") }),
        kept(3, { links: pdf("javascript:alert(1)") }),
        kept(4, { title: 4 }),
        kept(5, { links: "https://a.dev/" }),
        kept(6, { authors: "Ada" }),
        kept(7, { topics: null }),
        null,
        "a book",
      ],
    }),
  );
  await put("fpb.json", "[]");
  const books = await allBooks(folder, []);
  expect(books.map((book) => [book.id, book.title])).toEqual([[id(1), "Marketing 1"]]);
});

test("checks every field it remembered", async () => {
  await put(
    "otl.json",
    state({
      books: [
        kept(1, {
          page: "javascript:alert(1)",
          title: "<img src=x>Mar\u200bketing",
          authors: ["<b>Ada</b>\u202e Example", ""],
          topics: ["cooking", "marketing", "software", "marketing"],
          review: "A review",
        }),
        kept(2, { page: "https://elsewhere.example.org/x" }),
        { ...kept(3), id: bookId("fpb", "3") },
        { ...kept(4), source: "fpb" },
      ],
    }),
  );
  const books = await allBooks(folder, []);
  expect(books.map((book) => book.id).sort()).toEqual([id(1), id(2)].sort());
  const first = books.find((book) => book.id === id(1))!;
  const { seen, ...whole } = kept(1);
  expect(seen).toBe(1);
  expect(first).toStrictEqual({
    ...whole,
    page: null,
    title: "Marketing",
    authors: ["Ada Example"],
    topics: ["software", "marketing"],
  });
  expect(books.find((book) => book.id === id(2))!.page).toBeNull();
});

test("says how old the books are", async () => {
  const old = new Date(start - 20 * day).toISOString();
  await put("otl.json", state({ readAt: old, books: [kept(1)] }));
  await put("openstax.json", {
    readAt,
    books: [{ ...kept(2), id: bookId("openstax", "2"), source: "openstax", page: null }],
  });
  const { problems, list } = await written();
  expect(list!.readAt).toBe(readAt);
  expect(list!.books.map((book) => book.id)).toEqual([bookId("openstax", "2"), id(1)]);
  expect(problems).toEqual([`otl: not read since ${old.slice(0, 10)}`]);
});

test("publishes nothing without the excluded list", async () => {
  await put("otl.json", state({ readAt, books: [kept(1)] }));
  for (const excluded of [missing, "{", {}, [1], "null"]) {
    const { problems, list } = await written(excluded);
    expect(list, String(excluded)).toBeNull();
    expect(problems.join()).toContain("library-excluded");
  }
});

test("counts a book once", async () => {
  await put("otl.json", state({ round: 2, before: 5, books: range(1, 5).map((n) => kept(n)) }));
  // Books 1 and 2 stand on both pages: two of five are less than half.
  const site = library({ total: 2, books: () => [1, 2] });
  const { problems } = await run(site);
  expect(problems.join()).toContain("saw only 2 of 5");
  expect(await ids()).toEqual(range(1, 5).map(id));
});

test("remembers the time of a failed request", async () => {
  for (const fail of [() => "no", () => undefined]) {
    await rm(folder, { recursive: true, force: true });
    time = start;
    const site = library({ fail, takes: 1000 });
    await run(site, 1);
    expect((await memory()).askedAt).toBe(start + 1000);
    await run(site, 1);
    expect(site.at[1]! - site.at[0]!).toBe(121_000);
  }
});

test("says when there is no memory", async () => {
  const none = "otl: there is no memory, so it starts anew";
  const site = library();
  expect((await run(site, 0)).problems).toEqual([none]);
  const first = await run(site, 1);
  expect(first.problems).toEqual([none]);
  // Nothing is known of a request before, so none is waited for.
  expect(waits).toEqual([]);
  expect((await run(site, 1)).problems).toEqual([]);
});

const many = (count: number, over: Record<string, unknown> = {}) => range(1, count).map((n) => kept(n, over));

test("remembers at most 10,000 books", async () => {
  await put("otl.json", state({ round: 2, readAt, before: 9999, books: many(9999) }));
  // One known, and two new ones for which there is room for one.
  const site = library({ books: () => [1, 20_001, 20_002] });
  const { problems } = await run(site, 1);
  expect(problems).toEqual(["otl: 1 new books are not remembered, as no more than 10000 are"]);
  const books = (await memory()).books as (Book & { seen: number })[];
  expect(books).toHaveLength(10_000);
  expect(books.at(-1)!.id).toBe(id(20_001));
  expect(books[0]).toMatchObject({ id: id(1), seen: 2 });
});

test("does not take a cache over the limit", async () => {
  await put("otl.json", state({ readAt, books: many(10_001) }));
  const { problems, list } = await written();
  expect(list).toBeNull();
  expect(problems).toContain("otl.json holds more than 10000 books");
  expect(problems.join()).toContain("books.json is not written");
  expect(await allBooks(folder, [])).toEqual([]);
  const site = library();
  expect((await run(site, 1)).problems.join()).toContain("remembered books are lost");
  expect(await ids()).toEqual([id(1)]);
});

test("publishes at most 10,000 books", async () => {
  await put("otl.json", state({ readAt, books: many(5000) }));
  const openstax = (count: number) =>
    range(1, count).map((n) => ({ ...kept(n), id: bookId("openstax", String(n)), source: "openstax", page: null }));
  await put("openstax.json", { readAt, books: openstax(5001) });
  const over = await written();
  expect(over.list).toBeNull();
  expect(over.problems).toEqual(["more than 10000 books, so books.json is not written"]);
  await put("openstax.json", { readAt, books: openstax(5000) });
  expect((await written()).list!.books).toHaveLength(10_000);
});

const remembered = async () => (await memory()).books as (Book & { seenAt: number })[];
/** A memory whose next run passes over its last page and so ends the round, without a request. */
const ending = (books: unknown[], over: Record<string, unknown> = {}) =>
  state({ round: 2, page: 2, pages: 2, failures: 3, readAt, before: books.length, books, ...over });

test("lets made-up books go once the library is back", async () => {
  let shelf = [1, 2, 3];
  const site = library({ total: 1, books: () => shelf });
  await run(site);
  // One bad day, with more made-up books than there are real ones.
  later();
  shelf = range(101, 110);
  await run(site);
  shelf = [1, 2, 3];
  for (let i = 0; i < 30; i += 1) {
    later();
    await run(site);
  }
  expect(await ids()).toHaveLength(13);
  later();
  const { problems } = await run(site);
  expect(await ids()).toEqual([1, 2, 3].map(id));
  expect(problems.join()).toContain("saw only 3 of 13 remembered books, so only the 10 not seen for 30 days are dropped");
  expect((await remembered())[0]!.seenAt).toBe(time);
  later();
  expect((await run(site)).problems).toEqual([]);
});

test("lets an old book go although a page was passed over", async () => {
  await put(
    "otl.json",
    ending([
      kept(1, { seenAt: start - 30 * day - 1 }),
      kept(2, { seenAt: start - 30 * day }),
      // Seen by this round, whatever its time says.
      kept(3, { seen: 2, seenAt: start - 40 * day }),
    ]),
  );
  const site = library();
  await run(site);
  expect(site.asked).toEqual([]);
  expect(await ids()).toEqual([id(2), id(3)]);
});

test("lets no book go while the library cannot be read", async () => {
  const books = [kept(1, { seenAt: start - 40 * day }), kept(2, { seenAt: start - 40 * day })];
  for (const last of [new Date(start - 31 * day).toISOString(), null]) {
    await put("otl.json", state({ round: 2, pages: 1, readAt: last, before: 2, books }));
    time = start;
    const site = library({ fail: () => "no" });
    for (let i = 0; i < 4; i += 1) {
      await run(site);
      later();
    }
    expect(await memory()).toMatchObject({ round: 3 });
    expect(await ids()).toEqual([id(1), id(2)]);
  }
});

test("counts a book without a time as seen now", async () => {
  await put("otl.json", ending([kept(1), kept(2, { seenAt: "long ago" }), kept(3, { seenAt: start + 400 * day })]));
  const site = library();
  await run(site);
  expect((await remembered()).map(({ seenAt }) => seenAt)).toEqual([start, start, start]);
});
