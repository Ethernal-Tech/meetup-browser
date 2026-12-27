// One book that more than one source lists, or that one lists twice, is published once.
import type { Book } from "../../src/lib/books/types";
import { inFilterOrder, linksOf, sources } from "./rules";

const ordinals = "first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|\\d{1,2}(?:st|nd|rd|th)";
const edition = new RegExp(` (?:\\d{1,2}e|(?:${ordinals}) (?:edition|ed))$`);
const suffixes = new Set(["jr", "sr", "ii", "iii", "iv", "phd", "md"]);

/** Titles are compared without case, punctuation or edition. `+` and `#` stay: C, C++ and C# differ. */
const titleKey = (title: string) =>
  title
    .toLowerCase()
    .replace(/(?!#)\p{P}/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(edition, "");

const institutions = new Set(["university", "institute", "college"]);

/** The word by which an author is known, if there is one. The lists also name schools. */
function lastName(author: string): string | undefined {
  const words = author
    .toLowerCase()
    // "Ada Example at Sample University"
    .split(" at ")[0]!
    .replace(/[^\p{L}\p{M}\p{N}\s-]/gu, "")
    .split(/\s+/)
    .filter(Boolean);
  if (words.at(-2) === "et" && words.at(-1) === "al") words.splice(-2);
  while (suffixes.has(words.at(-1) ?? "")) words.pop();
  return words.some((word) => institutions.has(word)) ? undefined : words.at(-1);
}

/** A book with what it is compared by. */
function marked(book: Book) {
  const urls = book.links.map(({ url }) => url);
  return {
    book,
    names: book.authors.flatMap((authors) => authors.split(/ (?:and|&) /)).map(lastName).filter(Boolean),
    urls,
    hosts: urls.map((url) => URL.parse(url)?.hostname),
  };
}
type Marked = ReturnType<typeof marked>;

const shared = <T>(one: T[], other: T[]) => one.some((value) => other.includes(value));

/** Whether two books of one title are one. */
const same = (a: Marked, b: Marked) =>
  shared(a.names, b.names) ||
  shared(a.urls, b.urls) ||
  ((a.book.authors.length === 0 || b.book.authors.length === 0) && shared(a.hosts, b.hosts));

/** The books that are one, also through a third. So the order of the books does not matter. */
function groupsOf(books: Book[]): Book[][] {
  const titles = new Map<string, Marked[][]>();
  for (const book of books) {
    // A title of punctuation only says nothing, so such a book stays alone.
    const key = titleKey(book.title) || book.id;
    const one = marked(book);
    const joined: Marked[][] = [];
    const apart: Marked[][] = [];
    for (const group of titles.get(key) ?? []) {
      (group.some((other) => same(one, other)) ? joined : apart).push(group);
    }
    apart.push([one, ...joined.flat()]);
    titles.set(key, apart);
  }
  return [...titles.values()].flat().map((group) => group.map(({ book }) => book));
}

const byId = (a: Book, b: Book) => (a.id < b.id ? -1 : 1);

/** The book of the first source, with what it lacks taken from the others. */
function oneOf(group: Book[]): Book {
  const members = group.sort((a, b) => sources.indexOf(a.source) - sources.indexOf(b.source) || byId(a, b));
  const kept = members[0]!;
  const named = members.flatMap(({ source, alsoIn }) => [source, ...alsoIn]);
  return {
    ...kept,
    topics: inFilterOrder(members.flatMap(({ topics }) => topics)),
    licence: members.find(({ licence }) => licence !== null)?.licence ?? null,
    // The terms of OpenStax reserve its text.
    description: members.find((book) => book.source !== "openstax" && book.description !== null)?.description ?? null,
    links: linksOf(members.flatMap(({ links }) => links)),
    alsoIn: sources.filter((source) => source !== kept.source && named.includes(source)),
  };
}

/** Each book once, sorted by id. A group with an excluded id is left out whole. */
export function mergeBooks(books: Book[], excluded: ReadonlySet<string>): Book[] {
  return groupsOf(books)
    .filter((group) => !group.some(({ id }) => excluded.has(id)))
    .map(oneOf)
    .sort(byId);
}
