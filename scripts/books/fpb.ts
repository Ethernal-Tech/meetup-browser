// The programming books of Free Programming Books: two lists in Markdown, written by many, read line
// by line. Nothing is taken as it is. See docs/sources.md.
import type { Book } from "../../src/lib/books/types";
import type { Get } from "../get";
import { bookId, inFilterOrder, linksOf, textOf, topicsOfBook } from "./rules";

const folder = "https://raw.githubusercontent.com/EbookFoundation/free-programming-books/main/books/";
const lists = [`${folder}free-programming-books-subjects.md`, `${folder}free-programming-books-langs.md`];
const longestLine = 2000;
const mostAuthors = 10;
const passedOver = ["index", "meta-lists"];
const licence = /^(CC0|CC BY(?:-NC)?(?:-SA|-ND)?)(?: \d\.\d)?$/;

/** For each opening bracket of a text, where it closes. In one pass, whatever a line holds. */
function pairs(text: string): Map<number, number> {
  const open: Record<"[" | "(", number[]> = { "[": [], "(": [] };
  const found = new Map<number, number>();
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (char === "\\") i += 1;
    else if (char === "[" || char === "(") open[char].push(i);
    else if (char === "]" || char === ")") {
      const from = open[char === "]" ? "[" : "("].pop();
      if (from !== undefined) found.set(from, i);
    }
  }
  return found;
}

/** The link `[label](address)` that starts at `from`. */
function linkAt(text: string, from: number, closes: Map<number, number>) {
  const middle = text[from] === "[" ? closes.get(from) : undefined;
  if (middle === undefined || text[middle + 1] !== "(") return null;
  const end = closes.get(middle + 1);
  if (end === undefined) return null;
  return { label: text.slice(from + 1, middle), address: text.slice(middle + 2, end).trim(), end };
}

/** What follows the link of an entry: its authors, its notes in brackets and its further PDF links. */
function partsOf(rest: string) {
  const pdfs: string[] = [];
  let closes = pairs(rest);
  let plain = "";
  for (let i = 0; i < rest.length; i += 1) {
    const link = linkAt(rest, i, closes);
    if (!link) plain += rest[i];
    else {
      if (link.label === "(PDF)") pdfs.push(link.address);
      // A label in brackets names a format; any other one stays as text.
      else if (!link.label.startsWith("(")) plain += link.label;
      i = link.end;
    }
  }
  closes = pairs(plain);
  const notes: string[] = [];
  let outside = "";
  for (let i = 0; i < plain.length; i += 1) {
    const end = plain[i] === "(" ? closes.get(i) : undefined;
    if (end === undefined) outside += plain[i];
    else {
      notes.push(plain.slice(i + 1, end).trim());
      outside += "()";
      i = end;
    }
  }
  const dash = outside.search(/ [-–] /);
  const authors = (dash < 0 ? "" : outside.slice(dash + 3).split("(")[0]!)
    .split(",")
    .map((name) => textOf(name.replaceAll("*", "")))
    .filter((name) => name !== null)
    .slice(0, mostAuthors);
  return { authors, notes, pdfs };
}

/** The book of the line of an entry under these headings, or `null` for one that is not taken. */
function bookOf(entry: string, link: NonNullable<ReturnType<typeof linkAt>>, headings: string[]): Book | null {
  // Markdown escapes a mark with a backslash.
  const title = textOf(link.label.replace(/\\([!-/:-@[-`{-~])/g, "$1"));
  if (!title) return null;
  const { authors, notes, pdfs } = partsOf(entry.slice(link.end + 1));
  const under = headings.map((heading) => heading.toLowerCase());
  const mathematics = under.includes("mathematics") && !under.includes("mathematics for computer science");
  const topics = topicsOfBook(mathematics ? headings : [...headings, "Computer Science"], title);
  const pdf = notes.some((note) => /\bPDF\b/.test(note)) || link.address.toLowerCase().endsWith(".pdf");
  const links = linksOf([
    { kind: pdf ? "pdf" : "online", url: link.address },
    ...pdfs.map((url) => ({ kind: "pdf", url })),
  ]);
  if (topics.length === 0 || links.length === 0) return null;
  return {
    // One address can hold two books.
    id: bookId("fpb", `${link.address}\n${title.toLowerCase()}`),
    title,
    authors,
    year: null,
    topics,
    licence: notes.map((note) => licence.exec(note)?.[1]).find(Boolean) ?? null,
    description: null,
    rating: null,
    reviews: 0,
    links,
    page: null,
    source: "fpb",
    alsoIn: [],
  };
}

/** An entry that stands in a list more than once, as one book. */
const joined = (one: Book, other: Book): Book => ({
  ...one,
  authors: one.authors.length > 0 ? one.authors : other.authors,
  topics: inFilterOrder([...one.topics, ...other.topics]),
  licence: one.licence ?? other.licence,
  links: linksOf([...one.links, ...other.links]),
});

/** The books of the lists. Throws when a list has no entry at all. */
export function fpbBooks(files: Buffer[]): Book[] {
  const books = new Map<string, Book>();
  for (const file of files) {
    let section: string | null = null;
    let part: string | null = null;
    let entries = 0;
    for (const whole of file.toString().split("\n")) {
      if (whole.length > longestLine) continue;
      // Non-breaking spaces and backticks stand for spaces.
      const line = whole.replace(/[\s`]+/g, " ").trim();
      const heading = /^#{1,4} /.exec(line)?.[0];
      if (heading) {
        const level = heading.length - 1;
        const name = textOf(line.slice(heading.length));
        if (level === 4) part = name;
        else {
          section = level === 3 ? name : null;
          part = null;
        }
        continue;
      }
      const headings = [section, part].filter((name) => name !== null);
      if (!line.startsWith("* [") || headings.some((name) => passedOver.includes(name.toLowerCase()))) continue;
      const link = linkAt(line, 2, pairs(line));
      if (!link) continue;
      entries += 1;
      const book = bookOf(line, link, headings);
      if (!book) continue;
      const known = books.get(book.id);
      books.set(book.id, known ? joined(known, book) : book);
    }
    // An error page can come with status 200.
    if (entries === 0) throw new Error("a list has no entry");
  }
  return [...books.values()];
}

/** The books of both lists. One that cannot be read fails the whole read. */
export async function readFpb(get: Get): Promise<Book[]> {
  const files: Buffer[] = [];
  for (const list of lists) files.push(await get(list));
  return fpbBooks(files);
}
