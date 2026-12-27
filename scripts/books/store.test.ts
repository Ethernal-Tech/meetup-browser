import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import type { Book } from "../../src/lib/books/types";
import { bookId } from "./rules";
import { allBooks, pageLimit, readBooks, readOtl, staleSources, writeBooks } from "./store";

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

test("remembers at most 4,000 textbooks", async () => {
  await put("otl.json", state({ round: 2, readAt, before: 3999, books: many(3999) }));
  // One known, and two new ones for which there is room for one.
  const site = library({ books: () => [1, 20_001, 20_002] });
  const { problems } = await run(site, 1);
  expect(problems).toEqual(["otl: 1 new books are not remembered, as no more than 4000 are"]);
  const books = (await memory()).books as (Book & { seen: number })[];
  expect(books).toHaveLength(4000);
  expect(books.at(-1)!.id).toBe(id(20_001));
  expect(books[0]).toMatchObject({ id: id(1), seen: 2 });
});

test("does not take a cache over the limit", async () => {
  await put("otl.json", state({ readAt, books: many(4001) }));
  const { problems, list } = await written();
  expect(list).toBeNull();
  expect(problems).toContain("otl.json holds more than 4000 books");
  expect(await allBooks(folder, [])).toEqual([]);
  const site = library();
  expect((await run(site, 1)).problems.join()).toContain("remembered books are lost");
  expect(await ids()).toEqual([id(1)]);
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

// The two weekly sources.

const listAddress = "https://openstax.org/apps/cms/api/v2/pages/30/";
const weekAgo = new Date(start - 7 * day).toISOString();

/** A made-up OpenStax and made-up programming lists. `fail` throws, or gives the body as it is. */
function shelves({
  openstax = [1],
  lists = [[1], [2]],
  fail = () => undefined,
  takes = 0,
}: {
  openstax?: number[];
  lists?: number[][];
  fail?: (url: string) => Error | string | undefined;
  takes?: number;
} = {}) {
  const site = { openstax, lists, fail, takes, asked: [] as string[], at: [] as number[], get };
  async function get(url: string): Promise<Buffer> {
    site.asked.push(url);
    site.at.push(time);
    time += site.takes;
    const failed = site.fail(url);
    if (failed instanceof Error) throw failed;
    if (failed !== undefined) return Buffer.from(failed);
    const json = (value: unknown) => Buffer.from(JSON.stringify(value));
    if (url === listAddress) return json({ books: site.openstax.map((n) => ({ id: n, book_state: "live" })) });
    const page = /^https:\/\/openstax\.org\/apps\/cms\/api\/v2\/pages\/(\d+)\/$/.exec(url)?.[1];
    if (page) {
      return json({
        title: `Software ${page}`,
        meta: { locale: "en", slug: `software-${page}` },
        pdf_url: `https://assets.openstax.org/${page}.pdf`,
      });
    }
    const list = url.endsWith("-subjects.md") ? 0 : 1;
    const lines = site.lists[list]!.map((n) => `* [Programming ${n}](https://books.example.org/${n})`);
    return Buffer.from(["### Programming", ...lines].join("\n"));
  }
  return site;
}
type Shelves = ReturnType<typeof shelves>;

/** `npm run books` with `BOOKS_PAGES=0`, unless told otherwise. */
const weekly = (site: Shelves, textbooks = library(), limit = 0) =>
  readBooks(folder, { otl: textbooks.get, weekly: site.get }, { limit, ...clock });

const address = (n: number) => `https://books.example.org/${n}`;
const listId = (n: number) => bookId("fpb", `${address(n)}\nprogramming ${n}`);
const openId = (n: number) => bookId("openstax", String(n));
/** A remembered book of the programming lists, and one of OpenStax. */
const listed = (n: number, over: Record<string, unknown> = {}) => {
  const { seen, ...book } = kept(n);
  expect(seen).toBe(1);
  return {
    ...book,
    id: listId(n),
    title: `Programming ${n}`,
    topics: ["software"],
    links: [{ kind: "online", url: address(n) }],
    description: null,
    rating: null,
    reviews: 0,
    page: null,
    source: "fpb",
    seenAt: start - 7 * day,
    ...over,
  };
};
const open = (n: number, over: Record<string, unknown> = {}) =>
  listed(n, {
    id: openId(n),
    title: `Software ${n}`,
    links: [{ kind: "pdf", url: `https://assets.openstax.org/${n}.pdf` }],
    source: "openstax",
    ...over,
  });

const text = (source: string) => readFile(path.join(folder, `${source}.json`), "utf8").catch(() => null);
const file = async (source: string) =>
  JSON.parse((await text(source))!) as { readAt: string; books: (Book & { seenAt: number })[] };
const idsOf = async (source: string) => (await file(source)).books.map((book) => book.id).sort();
const sorted = (list: string[]) => [...list].sort();

test("keeps what a source had", async () => {
  const hundred = range(1, 100);
  await put("fpb.json", { readAt: weekAgo, books: hundred.map((n) => listed(n)) });
  await put("openstax.json", { readAt: weekAgo, books: hundred.map((n) => open(n)) });
  const [programming, openstax] = [await text("fpb"), await text("openstax")];

  // One of the two lists fails, and one of three books of OpenStax.
  const broken = shelves({
    openstax: [1, 2, 3],
    fail: (url) => (url.endsWith("-langs.md") || url.endsWith("/pages/2/") ? new Error("HTTP 500") : undefined),
  });
  const { problems } = await weekly(broken);
  expect(await text("fpb")).toBe(programming);
  expect(await text("openstax")).toBe(openstax);
  expect(problems.join()).toMatch(/fpb: not read/);
  expect(problems.join()).toMatch(/openstax: not read/);

  // Ten of a hundred.
  later();
  const few = await weekly(shelves({ openstax: range(1, 10), lists: [range(1, 5), range(6, 10)] }));
  expect(few.problems.join()).toContain("fpb: saw only 10 of 100 remembered books");
  expect(few.problems.join()).toContain("openstax: saw only 10 of 100 remembered books");
  for (const source of ["fpb", "openstax"]) {
    expect(await idsOf(source)).toHaveLength(100);
    expect((await file(source)).readAt).toBe(weekAgo);
  }
});

test("remembers at most its share of a weekly source", async () => {
  await put("openstax.json", { readAt: weekAgo, books: range(1, 1001).map((n) => open(n)) });
  const { problems } = await weekly(shelves({ openstax: [5000, 1], lists: [range(1, 4000), range(4001, 5001)] }));
  expect(problems.join()).toContain("fpb: 1 books are not remembered, as no more than 5000 are");
  expect(problems.join()).toContain("openstax: 2 books are not remembered, as no more than 1000 are");
  expect((await file("fpb")).books).toHaveLength(5000);
  const books = (await file("openstax")).books;
  expect(books).toHaveLength(1000);
  expect(books.find((book) => book.id === openId(1))!.seenAt).toBe(time);
  expect(books.map((book) => book.id)).not.toContain(openId(5000));
});

/** `count` books of each source, no two with one title. */
async function fill(counts: { otl: number; openstax: number; fpb: number }) {
  await put("otl.json", state({ readAt, books: range(1, counts.otl).map((n) => kept(n)) }));
  await put("openstax.json", { readAt, books: range(1, counts.openstax).map((n) => open(n)) });
  await put("fpb.json", { readAt, books: range(1, counts.fpb).map((n) => listed(n)) });
}

test("leaves out only the source over its limit", { timeout: 30_000 }, async () => {
  await fill({ otl: 2, openstax: 1001, fpb: 3 });
  const { problems, list } = await written();
  expect(problems).toEqual(["openstax.json holds more than 1000 books"]);
  const expected = sorted([id(1), id(2), listId(1), listId(2), listId(3)]);
  expect(list!.books.map((book) => book.id)).toEqual(expected);
  expect((await allBooks(folder, [])).map((book) => book.id)).toEqual(expected);
});

test("publishes within the limit", { timeout: 30_000 }, async () => {
  await fill({ otl: 4000, openstax: 1000, fpb: 5000 });
  const full = await written();
  expect(full.problems).toEqual([]);
  expect(full.list!.books).toHaveLength(10_000);
  await fill({ otl: 4000, openstax: 1001, fpb: 5000 });
  expect((await written()).list!.books).toHaveLength(9000);
});

test("lets an unseen weekly book go after 30 days", async () => {
  await put("openstax.json", {
    readAt: weekAgo,
    books: [open(1, { seenAt: start - 30 * day - 1 }), open(2, { seenAt: start - 30 * day })],
  });
  await weekly(shelves({ openstax: [3] }));
  expect(await idsOf("openstax")).toEqual(sorted([openId(2), openId(3)]));
  expect((await file("openstax")).readAt).toBe(new Date(start).toISOString());
});

test("lets no book go while a source cannot be read", async () => {
  const old = { seenAt: start - 40 * day };
  await put("openstax.json", { readAt: new Date(start - 40 * day).toISOString(), books: [1, 2, 3].map((n) => open(n, old)) });
  const before = await text("openstax");
  for (let i = 0; i < 3; i += 1) {
    await weekly(shelves({ fail: () => new Error("HTTP 500") }));
    later();
  }
  expect(await text("openstax")).toBe(before);
  await weekly(shelves({ openstax: [1, 3] }));
  expect(await idsOf("openstax")).toEqual(sorted([openId(1), openId(3)]));
});

test("lets planted books go", async () => {
  const site = shelves({ openstax: [1, 2, 3] });
  const week = async () => {
    const result = await weekly(site);
    time += 7 * day;
    return result;
  };
  await week();
  // A bad answer, with more books than the source has.
  site.openstax = range(101, 110);
  await week();
  site.openstax = [1, 2, 3];
  for (let i = 0; i < 4; i += 1) expect((await week()).problems.join()).toContain("saw only 3 of 13");
  expect(await idsOf("openstax")).toHaveLength(13);
  await week();
  expect(await idsOf("openstax")).toEqual(sorted([1, 2, 3].map(openId)));
  expect((await week()).problems.join()).not.toContain("openstax");
  expect((await file("openstax")).readAt).toBe(new Date(time - 7 * day).toISOString());
});

test("counts a weekly book without a time as seen now", async () => {
  await put("openstax.json", {
    readAt: weekAgo,
    books: [open(1, { seenAt: undefined }), open(2, { seenAt: "long ago" }), open(3, { seenAt: start + 400 * day })],
  });
  await weekly(shelves({ openstax: [4, 5] }));
  const books = (await file("openstax")).books;
  expect(books.map((book) => book.seenAt)).toEqual([start, start, start, start, start]);
});

test("removes a merged book", async () => {
  const same = { title: "Marketing 1" };
  await put("otl.json", state({ readAt, books: [kept(1)] }));
  await put("openstax.json", { readAt, books: [open(1, same)] });
  expect((await allBooks(folder, [])).map((book) => [book.id, book.alsoIn])).toEqual([[id(1), ["openstax"]]]);
  expect(await allBooks(folder, [openId(1)])).toEqual([]);
});

test("publishes a merged book once", async () => {
  await put("otl.json", state({ readAt, books: [kept(1)] }));
  await put("fpb.json", { readAt, books: [listed(1, { title: "Marketing 1" })] });
  const one = await written();
  expect(one.list!.books.map((book) => [book.id, book.alsoIn])).toEqual([[id(1), ["fpb"]]]);
  await rm(path.join(root, "public"), { recursive: true });
  expect((await written([listId(1)])).list).toBeNull();
  await put("otl.json", state({ readAt, books: [kept(1), kept(2)] }));
  expect((await written([listId(1)])).list!.books.map((book) => book.id)).toEqual([id(2)]);
});

test("publishes what the weekly reader wrote", async () => {
  await weekly(shelves({ takes: 1000 }));
  const times = [(await file("openstax")).readAt, (await file("fpb")).readAt].sort();
  expect(times[0]).not.toBe(times[1]);
  const { problems, list } = await written([], new Date(time));
  expect(list!.readAt).toBe(times[1]);
  expect(list!.books).toHaveLength(3);
  expect(problems).toEqual([]);
  expect(await staleSources(folder, new Date(time))).toEqual([]);
});

test("reads a source once a week", async () => {
  const asks = (site: Shelves, host: string) => site.asked.filter((url) => new URL(url).hostname === host).length;
  await put("fpb.json", { readAt: new Date(start - 6 * day).toISOString(), books: [listed(1)] });
  await put("openstax.json", { readAt: new Date(start - 6 * day - 1).toISOString(), books: [open(1)] });
  const textbooks = library();
  const first = shelves();
  await weekly(first, textbooks);
  expect(textbooks.asked).toEqual([]);
  expect(first.asked).toEqual([listAddress, "https://openstax.org/apps/cms/api/v2/pages/1/"]);

  await rm(folder, { recursive: true });
  const none = shelves();
  await weekly(none);
  expect(asks(none, "openstax.org")).toBe(2);
  expect(none.asked.filter((url) => url.startsWith("https://raw.githubusercontent.com/"))).toEqual([
    "https://raw.githubusercontent.com/EbookFoundation/free-programming-books/main/books/free-programming-books-subjects.md",
    "https://raw.githubusercontent.com/EbookFoundation/free-programming-books/main/books/free-programming-books-langs.md",
  ]);

  // A time still to come would keep the source unread for good.
  for (const content of ["{", "[]", { readAt, books: [null] }, { readAt: new Date(start + 400 * day).toISOString(), books: [] }]) {
    await put("openstax.json", content);
    const site = shelves();
    const { problems } = await weekly(site);
    expect(asks(site, "openstax.org"), JSON.stringify(content)).toBe(2);
    expect(asks(site, "raw.githubusercontent.com")).toBe(0);
    if (typeof content === "string" || Array.isArray(content.books) && content.books.includes(null)) {
      expect(problems.join()).toContain("openstax: the memory cannot be read");
    }
  }
});

test("does not take an empty first read", async () => {
  const nothing: [string, (url: string) => string | undefined][] = [
    ["another shape", (url) => (url === listAddress ? '{"items":[]}' : "<html>Not found</html>")],
    ["no live book", (url) => (url === listAddress ? '{"books":[{"id":1,"book_state":"retired"}]}' : "### C\n")],
    ["no book of ours", (url) => (url.endsWith("/pages/1/") ? '{"title":"Calculus","meta":{"locale":"en"}}' : undefined)],
  ];
  for (const [name, fail] of nothing) {
    for (let i = 0; i < 2; i += 1) {
      const site = shelves({ fail, lists: name === "no book of ours" ? [[], []] : [[1], [2]] });
      const { problems } = await weekly(site);
      expect(site.asked, name).toContain(listAddress);
      expect(problems.join(), name).toMatch(/fpb: not read/);
      expect(problems.join(), name).toMatch(/openstax: not read/);
      expect([await text("fpb"), await text("openstax")], name).toEqual([null, null]);
      later();
    }
  }
});

test("stops a slow weekly read", async () => {
  await put("openstax.json", { readAt: weekAgo, books: [open(1)] });
  const before = await text("openstax");
  // Five pages of the textbook library take 50 minutes of the same run.
  const textbooks = library({ total: 100, takes: 10 * minute });
  const site = shelves({ openstax: range(1, 100), takes: minute });
  const { problems } = await weekly(site, textbooks, 25);
  expect(textbooks.asked).toEqual(range(1, 5));
  expect(site.at.at(-1)! - start).toBeLessThanOrEqual(70 * minute);
  expect(site.asked.length).toBeGreaterThan(10);
  expect(site.asked.length).toBeLessThan(30);
  expect(problems.join()).toMatch(/openstax: not read: ".*no time left/);
  expect(await text("openstax")).toBe(before);
  // The lists are read first, so that slow pages cannot keep them out.
  expect(await idsOf("fpb")).toHaveLength(2);
});

test("never fails the run", async () => {
  await put("otl.json", state({ readAt, books: [kept(1)] }));
  const textbooks = await text("otl");
  const nasty = "::stop-commands::x\n##[error]";
  const throwing = (url: string) => (url === listAddress ? new Error(nasty) : undefined);
  const garbage = (url: string) => (url.endsWith("/pages/1/") ? nasty : undefined);
  for (const [name, fail] of [["request", throwing], ["parse", garbage], ["write", () => undefined]] as const) {
    await rm(path.join(folder, "fpb.json"), { force: true });
    // A folder where the new file would be written.
    if (name === "write") await mkdir(path.join(folder, "openstax.json.new"), { recursive: true });
    const { problems } = await weekly(shelves({ fail }));
    const failed = problems.filter((problem) => problem.startsWith("openstax: not read: "));
    expect(failed, name).toHaveLength(1);
    expect(failed[0], name).not.toContain("\n");
    expect(failed[0], name).not.toContain("##[");
    expect(() => JSON.parse(failed[0]!.slice("openstax: not read: ".length)), name).not.toThrow();
    expect(await idsOf("fpb"), name).toEqual(sorted([listId(1), listId(2)]));
    expect(await text("openstax"), name).toBeNull();
    expect(await text("otl"), name).toBe(textbooks);
  }
});

test("keeps a removed book out", async () => {
  const same = { title: "Marketing 1" };
  const gone = { title: "Marketing 1", author: "Ada Example" };
  await put("otl.json", state({ readAt, books: [kept(1), kept(2)] }));
  await put("fpb.json", { readAt, books: [listed(1, same)] });
  expect((await written([gone])).list!.books.map((book) => book.id)).toEqual([id(2)]);
  // The source that listed it first is lost.
  await put("otl.json", state({ readAt, books: [kept(2)] }));
  expect((await written([gone])).list!.books.map((book) => book.id)).toEqual([id(2)]);
  expect((await allBooks(folder, [gone, id(2)])).map((book) => book.id)).toEqual([]);

  await rm(path.join(root, "public"), { recursive: true });
  for (const excluded of [
    [{}],
    [{ author: "Ada Example" }],
    [{ title: 1 }],
    [{ title: "?!" }],
    [{ title: "Marketing 1", author: "" }],
    [{ title: "Marketing 1", author: ["Ada Example"] }],
    [{ title: "Marketing 1", authour: "Ada Example" }],
    [["Marketing 1"]],
    [null],
    gone,
  ]) {
    const { problems, list } = await written(excluded);
    expect(list, JSON.stringify(excluded)).toBeNull();
    expect(problems.join(), JSON.stringify(excluded)).toContain("library-excluded");
  }
});

test("takes one book for each id of a weekly memory", async () => {
  const copies = [...Array.from({ length: 1000 }, () => open(1)), listed(9), { ...open(8), id: "openstax-x" }];
  await put("openstax.json", { readAt: weekAgo, books: copies });
  // Over the share only by its copies.
  await put("fpb.json", { readAt, books: Array.from({ length: 5001 }, () => listed(1)) });
  expect((await written()).problems).toEqual([]);
  expect((await allBooks(folder, [])).map((book) => book.id)).toEqual(sorted([openId(1), listId(1)]));

  const { problems } = await weekly(shelves({ openstax: [2, 3, 4] }));
  expect(problems.filter((problem) => problem.startsWith("openstax"))).toEqual([]);
  expect((await idsOf("openstax"))).toEqual(sorted([1, 2, 3, 4].map(openId)));
  expect((await file("openstax")).readAt).toBe(new Date(start).toISOString());
});
