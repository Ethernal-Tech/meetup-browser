// What was read of the sources of books, kept in `.books/`, and `books.json`, which is made of it.
// The textbook library is read a part each day, a round of all its pages taking many runs. The two
// other sources are read whole, once a week.
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Book, BookSource } from "../../src/lib/books/types";
import { quoted } from "../../src/lib/events/new-event";
import { cleaned } from "../details";
import type { Get } from "../get";
import { readFpb } from "./fpb";
import { isExcluded, mergeBooks, type Excluded } from "./merge";
import { readOpenstax } from "./openstax";
import { otlBooks } from "./otl";
import { inFilterOrder, linksOf, pageOf, scoreOf, sources, yearOf } from "./rules";

const otlPage = "https://open.umn.edu/opentextbooks/textbooks.json?page=";
/** The most pages of one run. */
const mostPages = 25;
/** Its robots.txt asks for this between two requests. */
const pause = 120_000;
/** A run asks for no page after this, so that the job ends in its time. */
const mostTime = 55 * 60_000;
/** A page on which this many runs failed is passed over. */
const mostFailures = 3;
/**
 * The most books remembered of a source, and published of it: 10,000 in all. Some 2,100 textbooks, 70
 * of OpenStax and 2,800 programming books are to be expected.
 */
const shares: Record<BookSource, number> = { otl: 4_000, openstax: 1_000, fpb: 5_000 };
/** A book that was not seen for this long leaves, whatever the rounds since were like. */
const longUnseen = 30 * 86_400_000;
const oldAfter = 14 * 86_400_000;
/** A weekly source is read once its latest successful read is older than this. */
const weeklyAfter = 6 * 86_400_000;
/** No weekly request is made this long after the run began, so that the job ends in its 90 minutes. */
const weeklyTime = 70 * 60_000;
/** The programming lists first: they are two requests, which slow pages of OpenStax must not keep out. */
const weeklySources = [
  ["fpb", readFpb],
  ["openstax", readOpenstax],
] as const;

type Remembered = Book & {
  /** The round in which it was last seen */
  seen: number;
  /** When it was last seen */
  seenAt: number;
};

/** `.books/otl.json` */
interface Memory {
  /** The next page to read */
  page: number;
  round: number;
  /** Of the next page */
  failures: number;
  /** When the last request was made */
  askedAt: number | null;
  /** When a page was last read */
  readAt: string | null;
  /** As the last page that was read said */
  pages: number | null;
  /** Whether a page of this round was passed over */
  passed: boolean;
  /** How many books were remembered when this round started */
  before: number;
  books: Remembered[];
}

/** `BOOKS_PAGES` can only lower the pages of a run. */
export function pageLimit(value: string | undefined): number {
  return value !== undefined && /^\d{1,2}$/.test(value) && Number(value) <= mostPages ? Number(value) : mostPages;
}

/** A file is replaced only once it is written whole. */
async function replace(file: string, content: unknown) {
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(`${file}.new`, JSON.stringify(content));
  await rename(`${file}.new`, file);
}

const isCount = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 0;

const timeOf = (value: unknown) => (typeof value === "string" && !Number.isNaN(Date.parse(value)) ? value : null);

/** When a book was last seen. Without a time, or with one still to come, it could never grow old. */
const sightOf = (value: unknown, now: number) => (typeof value === "number" && value <= now ? value : now);

function isRemembered(value: unknown): value is Remembered {
  const { id, seen } = (value ?? {}) as Partial<Remembered>;
  return typeof id === "string" && isCount(seen);
}

/** `found` is `lost` when there is a file and it cannot be read, or holds more than can be. */
async function load(file: string, now: number): Promise<{ memory: Memory; found: "read" | "none" | "lost" }> {
  const fresh: Memory = {
    page: 1,
    round: 1,
    failures: 0,
    askedAt: null,
    readAt: null,
    pages: null,
    passed: false,
    before: 0,
    books: [],
  };
  try {
    const read = JSON.parse(await readFile(file, "utf8")) as Partial<Record<keyof Memory, unknown>>;
    const { page, round, failures, askedAt, pages, before, books } = read;
    if (!isCount(page) || page < 1 || !isCount(round) || !isCount(failures)) throw new Error("another form");
    if (!Array.isArray(books) || books.length > shares.otl || !books.every(isRemembered)) throw new Error("another form");
    const memory: Memory = {
      page,
      round,
      failures,
      // A time that cannot be read may be that of a request just made.
      askedAt: askedAt === null ? null : typeof askedAt === "number" ? askedAt : now,
      readAt: timeOf(read.readAt),
      pages: isCount(pages) && pages > 0 ? pages : null,
      passed: read.passed === true,
      before: isCount(before) ? before : books.length,
      books: books.map((book) => ({ ...book, seenAt: sightOf(book.seenAt, now) })),
    };
    return { memory, found: "read" };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return { memory: fresh, found: "none" };
    // When the last request was made is lost too.
    return { memory: { ...fresh, askedAt: now }, found: "lost" };
  }
}

/** Gives the number of new books for which there was no room. */
function remember(memory: Memory, books: Book[], now: number): number {
  const known = new Map(memory.books.map((book) => [book.id, book]));
  let left = 0;
  for (const book of books) {
    if (!known.has(book.id) && known.size >= shares.otl) left += 1;
    else known.set(book.id, { ...book, seen: memory.round, seenAt: now });
  }
  memory.books = [...known.values()];
  return left;
}

/**
 * Drops what two rounds did not see, unless the round cannot be trusted, and what was long not seen,
 * and starts the next round.
 */
function finishRound(memory: Memory, now: number): string[] {
  const { round, before, passed, readAt } = memory;
  const seen = memory.books.filter((book) => book.seen === round).length;
  // An answer can be odd, and must not empty the library.
  const tooFew = seen * 2 < before;
  if (!tooFew && !passed) memory.books = memory.books.filter((book) => book.seen >= round - 1);
  // Nor may made-up books stay for good. Nothing grows old while the library cannot be read.
  let old = 0;
  if (readAt !== null && now - Date.parse(readAt) <= longUnseen) {
    const still = memory.books.filter((book) => book.seen === round || now - book.seenAt <= longUnseen);
    old = memory.books.length - still.length;
    memory.books = still;
  }
  memory.page = 1;
  memory.round += 1;
  memory.passed = false;
  memory.before = memory.books.length;
  if (!tooFew) return [];
  const dropped = old > 0 ? `only the ${old} not seen for 30 days are dropped` : "none are dropped";
  return [`otl: round ${round} saw only ${seen} of ${before} remembered books, so ${dropped}`];
}

/** Reads the next pages of the textbook library, at most `limit` of them. */
export async function readOtl(
  folder: string,
  get: Get,
  {
    limit,
    now = Date.now,
    wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)),
  }: { limit: number; now?: () => number; wait?: (ms: number) => Promise<void> },
): Promise<{ asked: number; page: number; round: number; problems: string[] }> {
  const file = path.join(folder, "otl.json");
  const started = now();
  const { memory, found } = await load(file, started);
  const problems: string[] = [];
  if (found === "none") problems.push("otl: there is no memory, so it starts anew");
  if (found === "lost") problems.push("otl: the memory cannot be read, so the remembered books are lost");
  let asked = 0;
  while (asked < limit) {
    const { page } = memory;
    if (memory.failures >= mostFailures) {
      problems.push(`otl: page ${page} is passed over after ${mostFailures} failures`);
      memory.passed = true;
    } else {
      // Also after the last request of an earlier run. Never longer, whatever the file says.
      const left = memory.askedAt === null ? 0 : Math.min(Math.max(memory.askedAt + pause - now(), 0), pause);
      if (now() + left - started >= mostTime) break;
      if (left > 0) await wait(left);
      // Before the request too: a run that is cut off has still asked.
      memory.askedAt = now();
      await replace(file, memory);
      asked += 1;
      let read: ReturnType<typeof otlBooks>;
      try {
        read = otlBooks(await get(`${otlPage}${page}`), new Date(now()));
      } catch (error) {
        memory.askedAt = now();
        memory.failures += 1;
        // The message can hold what the source sent.
        problems.push(`otl: page ${page} failed: ${quoted((error as Error | undefined)?.message)}`);
        await replace(file, memory);
        break;
      }
      memory.askedAt = now();
      memory.readAt = new Date(now()).toISOString();
      memory.pages = read.pages;
      const noRoom = remember(memory, read.books, now());
      if (noRoom > 0) problems.push(`otl: ${noRoom} new books are not remembered, as no more than ${shares.otl} are`);
    }
    memory.failures = 0;
    memory.page = page + 1;
    const over = memory.pages !== null && memory.page > memory.pages;
    if (over) problems.push(...finishRound(memory, now()));
    await replace(file, memory);
    if (over) break;
  }
  return { asked, page: memory.page, round: memory.round, problems };
}

const isIdOf = (id: unknown, source: BookSource): id is string =>
  typeof id === "string" && new RegExp(`^${source}-[0-9a-f]{12}$`).test(id);

/** A weekly file is taken with one book for each id, and only ids of its own source. */
function ownBooks<T>(books: T[], source: BookSource): T[] {
  const found = new Map<string, T>();
  for (const book of books) {
    const { id } = (book ?? {}) as Partial<Book>;
    if (isIdOf(id, source) && !found.has(id)) found.set(id, book);
  }
  return [...found.values()];
}

/** A remembered book of a weekly source. It is checked when `books.json` is made. */
type Seen = Book & { seenAt: number };

/** `.books/openstax.json` or `.books/fpb.json`. `lost` when there is a file and it cannot be read. */
async function loadWeekly(
  file: string,
  source: BookSource,
  now: number,
): Promise<{ readAt: string | null; books: Seen[]; lost: boolean }> {
  try {
    const read = JSON.parse(await readFile(file, "utf8")) as { readAt?: unknown; books?: unknown } | null;
    const books: unknown = read?.books;
    const hasId = (book: unknown) => typeof (book as Partial<Seen> | null)?.id === "string";
    if (!Array.isArray(books) || !books.every(hasId)) throw new Error("another form");
    return {
      readAt: timeOf(read?.readAt),
      books: ownBooks(books as Seen[], source).map((book) => ({ ...book, seenAt: sightOf(book.seenAt, now) })),
      lost: false,
    };
  } catch (error) {
    return { readAt: null, books: [], lost: (error as NodeJS.ErrnoException).code !== "ENOENT" };
  }
}

/**
 * Reads a weekly source when it is due, and joins what it lists with what is remembered. A read that
 * fails changes nothing. It never throws, so that a source never fails the run.
 */
async function readWeekly(
  folder: string,
  source: BookSource,
  read: () => Promise<Book[]>,
  now: () => number,
): Promise<string[]> {
  const problems: string[] = [];
  try {
    const file = path.join(folder, `${source}.json`);
    const memory = await loadWeekly(file, source, now());
    if (memory.lost) problems.push(`${source}: the memory cannot be read, so it starts anew`);
    const age = memory.readAt === null ? null : now() - Date.parse(memory.readAt);
    // A time still to come would keep the source unread.
    if (age !== null && age >= 0 && age <= weeklyAfter) return problems;

    const listed = new Map((await read()).map((book) => [book.id, book]));
    const before = memory.books.length;
    if (listed.size === 0 && before === 0) throw new Error("no book was found");
    const at = now();
    const known = new Set(memory.books.map((book) => book.id));
    // What was long not seen leaves first, so that it makes room.
    const still = memory.books.filter((book) => listed.has(book.id) || at - book.seenAt <= longUnseen);
    const all: Seen[] = [
      ...still.filter((book) => listed.has(book.id)).map((book) => ({ ...listed.get(book.id)!, seenAt: at })),
      ...still.filter((book) => !listed.has(book.id)),
      ...[...listed.values()].filter((book) => !known.has(book.id)).map((book) => ({ ...book, seenAt: at })),
    ];
    const share = shares[source];
    if (all.length > share) {
      problems.push(`${source}: ${all.length - share} books are not remembered, as no more than ${share} are`);
    }
    // An answer can be odd: then the next run reads again.
    const tooFew = listed.size * 2 < before;
    if (tooFew) {
      problems.push(`${source}: saw only ${listed.size} of ${before} remembered books, so the read does not count`);
    }
    await replace(file, { readAt: tooFew ? memory.readAt : new Date(at).toISOString(), books: all.slice(0, share) });
  } catch (error) {
    // The message can hold what the source sent.
    problems.push(`${source}: not read: ${quoted((error as Error | undefined)?.message)}`);
  }
  return problems;
}

/** The textbooks of the day, and then each weekly source that is due. */
export async function readBooks(
  folder: string,
  get: { otl: Get; weekly: Get },
  options: { limit: number; now?: () => number; wait?: (ms: number) => Promise<void> },
) {
  const now = options.now ?? Date.now;
  const started = now();
  const otl = await readOtl(folder, get.otl, options);
  const inTime: Get = async (url, limit) => {
    if (now() - started > weeklyTime) throw new Error("the run has no time left");
    return get.weekly(url, limit);
  };
  const problems = [...otl.problems];
  for (const [source, read] of weeklySources) {
    problems.push(...(await readWeekly(folder, source, () => read(inTime, now), now)));
  }
  return { ...otl, problems };
}

interface SourceFile {
  source: BookSource;
  readAt: string | null;
  /** `null` when the file cannot be read, or holds too many */
  books: unknown[] | null;
  tooMany?: boolean;
}

/** The files of `.books/` that are there. */
async function readFiles(folder: string): Promise<SourceFile[]> {
  const files: SourceFile[] = [];
  for (const source of sources) {
    try {
      const read = JSON.parse(await readFile(path.join(folder, `${source}.json`), "utf8")) as Partial<SourceFile>;
      if (!Array.isArray(read?.books)) throw new Error("another form");
      const books = source === "otl" ? read.books : ownBooks(read.books, source);
      const tooMany = books.length > shares[source];
      files.push({ source, readAt: timeOf(read.readAt), books: tooMany ? null : books, tooMany });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") files.push({ source, readAt: null, books: null });
    }
  }
  return files;
}

/** A remembered book, checked again by the rules of today and made anew, or `null`. */
function checked(value: unknown, source: BookSource, now: Date): Book | null {
  const book = (value ?? {}) as Partial<Record<keyof Book, unknown>>;
  const { id, title, authors, links, alsoIn } = book;
  const given = book.topics;
  if (!isIdOf(id, source) || book.source !== source) return null;
  if (typeof title !== "string" || !Array.isArray(authors) || !Array.isArray(given) || !Array.isArray(links)) return null;
  const text = (one: unknown) => (typeof one === "string" ? cleaned(one) : null);
  const shownTitle = text(title);
  const shownTopics = inFilterOrder(given);
  const shownLinks = linksOf(links.filter((link) => typeof link === "object" && link !== null));
  if (!shownTitle || shownTopics.length === 0 || shownLinks.length === 0) return null;
  return {
    id,
    title: shownTitle,
    authors: authors
      .map(text)
      .filter((author) => author !== null)
      .slice(0, 10),
    year: yearOf(book.year, now),
    topics: shownTopics,
    licence: text(book.licence),
    description: text(book.description),
    ...scoreOf(book.rating, book.reviews),
    links: shownLinks,
    page: pageOf(book.page, source),
    source,
    alsoIn: sources.filter((other) => other !== source && Array.isArray(alsoIn) && alsoIn.includes(other)),
  };
}

function booksOf(files: SourceFile[], excluded: Excluded[], now: Date): Book[] {
  const books = new Map<string, Book>();
  for (const { source, books: remembered } of files) {
    for (const value of remembered ?? []) {
      const book = checked(value, source, now);
      if (book && !books.has(book.id)) books.set(book.id, book);
    }
  }
  // The merge sees the removed books too: with one of them, those that are one with it leave.
  return mergeBooks([...books.values()], new Set(excluded));
}

/** The remembered books that may be published, sorted by id. */
export const allBooks = async (folder: string, excluded: Excluded[]): Promise<Book[]> =>
  booksOf(await readFiles(folder), excluded, new Date());

function oldOnes(files: SourceFile[], now: Date): string[] {
  return files.flatMap(({ source, readAt, books }) => {
    if (books === null) return [];
    if (readAt === null) return [`${source}: never read`];
    const at = Date.parse(readAt);
    return now.getTime() - at > oldAfter ? [`${source}: not read since ${new Date(at).toISOString().slice(0, 10)}`] : [];
  });
}

/** The sources with no successful read in 14 days. */
export const staleSources = async (folder: string, now: Date): Promise<string[]> =>
  oldOnes(await readFiles(folder), now);

/** How many books of each source are remembered. */
export const countBooks = async (folder: string): Promise<[BookSource, number][]> =>
  (await readFiles(folder)).map(({ source, books }) => [source, books?.length ?? 0]);

/** The books that are not published, or `null` when the list cannot be read. */
export async function readExcluded(file: string): Promise<Excluded[] | null> {
  try {
    const read: unknown = JSON.parse(await readFile(file, "utf8"));
    return Array.isArray(read) && read.every(isExcluded) ? read : null;
  } catch {
    return null;
  }
}

/** Writes `books.json` from what is remembered. It never throws, so that the events are published. */
export async function writeBooks(folder: string, excludedFile: string, target: string, now: Date): Promise<string[]> {
  const problems: string[] = [];
  try {
    const files = await readFiles(folder);
    // Such a file is left out alone.
    for (const { source, books, tooMany } of files) {
      if (books !== null) continue;
      problems.push(tooMany ? `${source}.json holds more than ${shares[source]} books` : `${source}.json cannot be read`);
    }
    problems.push(...oldOnes(files, now));
    const excluded = await readExcluded(excludedFile);
    // Without the list, a book that was removed on request would come back.
    if (!excluded) {
      return [...problems, `${path.basename(excludedFile)} is no list of ids and titles, so books.json is not written`];
    }
    const books = booksOf(files, excluded, now);
    const times = files.flatMap(({ readAt }) => (readAt === null ? [] : [Date.parse(readAt)]));
    if (books.length > 0 && times.length > 0) {
      await replace(target, { readAt: new Date(Math.max(...times)).toISOString(), books });
    }
  } catch (error) {
    problems.push(`books.json is not written: ${quoted((error as Error | undefined)?.message)}`);
  }
  return problems;
}
