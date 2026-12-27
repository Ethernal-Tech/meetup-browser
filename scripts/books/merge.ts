// One book that more than one source lists, or that one lists twice, is published once. A book that is
// removed on request is left out however it is listed.
import type { Book } from "../../src/lib/books/types";
import { inFilterOrder, linksOf, sources } from "./rules";

/** A book that is not published: the id of a listing, or a title and perhaps one of its authors. */
export type Excluded = string | { title: string; author?: string };

const ordinals = "first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|\\d{1,2}(?:st|nd|rd|th)";
const edition = new RegExp(` (?:\\d{1,2}e|(?:${ordinals}) (?:edition|ed))$`);
const suffixes = new Set(["jr", "sr", "ii", "iii", "iv", "phd", "md"]);
/** A name with one of these is that of a group of people, and is compared whole. */
const groupWords = new Set([
  "contributors",
  "foundation",
  "community",
  "team",
  "press",
  "project",
  "documentation",
  "university",
  "institute",
  "college",
]);
/** "and contributors" names nobody, as "et al." does. */
const andOthers = / (?:and|&) (?:(?:the|its|other) )?(?:contributors|others|community)$/;
const nobody = /^(?:(?:the|its|other) )?(?:contributors|others)$/;
const mostNames = 20;

/** Titles are compared without case, punctuation or edition. `+` and `#` stay: C, C++ and C# differ. */
const titleKey = (title: string) =>
  title
    .toLowerCase()
    .replace(/(?!#)\p{P}/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(edition, "");

const wordsOf = (name: string) =>
  name
    .replace(/[^\p{L}\p{M}\p{N}\s-]/gu, "")
    .split(/\s+/)
    .filter(Boolean);

function lastName(name: string): string | undefined {
  const words = wordsOf(name);
  if (words.at(-2) === "et" && words.at(-1) === "al") words.splice(-2);
  while (suffixes.has(words.at(-1) ?? "")) words.pop();
  return words.at(-1);
}

/** The words by which the authors that one text names are known. */
function namesIn(author: string): string[] {
  // "Ada Example at Sample University"
  const name = author.toLowerCase().split(" at ")[0]!.replace(andOthers, "");
  const words = wordsOf(name);
  if (words.some((word) => groupWords.has(word))) {
    const whole = words.join(" ");
    return nobody.test(whole) ? [] : [whole];
  }
  return name
    .split(/ (?:and|&) /)
    .filter((part) => !nobody.test(wordsOf(part).join(" ")))
    .map(lastName)
    .filter((found) => found !== undefined);
}

/**
 * For removal the names are wide, so that the person is found: the whole name, and the last name of
 * each one in it, also beside a school or for a name such as Press. A merge by these would join too
 * much.
 */
function wideNamesIn(author: string): string[] {
  // Who is not named stays nobody.
  if (namesIn(author).length === 0) return [];
  const name = author.toLowerCase();
  const people = name.split(" at ")[0]!.replace(andOthers, "").split(/ (?:and|&) /);
  return [wordsOf(name).join(" "), ...people.map(lastName).filter((found) => found !== undefined)];
}

/** The names of the authors, each once. A list can name any number. */
const namesOf = (authors: string[]) => [...new Set(authors.flatMap(namesIn))].slice(0, mostNames);

/** Whether a value of the list of removed books has one of its two shapes. */
export function isExcluded(value: unknown): value is Excluded {
  if (typeof value === "string") return true;
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const { title, author, ...other } = value as Record<string, unknown>;
  // A misspelled key, or a title or an author that nothing can match, would remove too much or nothing.
  return (
    Object.keys(other).length === 0 &&
    typeof title === "string" &&
    titleKey(title) !== "" &&
    (author === undefined || (typeof author === "string" && namesOf([author]).length > 0))
  );
}

/** A book with what it is compared by. */
function marked(book: Book) {
  const links = book.links.map(({ url }) => url);
  return {
    book,
    title: titleKey(book.title),
    names: namesOf(book.authors),
    // The page is compared as a link is, but not by its host: a source has all its pages on one.
    addresses: book.page === null ? links : [...links, book.page],
    hosts: links.map((url) => URL.parse(url)?.hostname ?? url),
  };
}
type Marked = ReturnType<typeof marked>;

/** Two books are in one group when they share a key, also through a third. */
function joined(books: Marked[], keysOf: (book: Marked) => string[]): Marked[][] {
  const parents = books.map((_, i) => i);
  const rootOf = (start: number) => {
    let i = start;
    while (parents[i] !== i) {
      parents[i] = parents[parents[i]!]!;
      i = parents[i]!;
    }
    return i;
  };
  const first = new Map<string, number>();
  books.forEach((book, i) => {
    for (const key of keysOf(book)) {
      const other = first.get(key);
      if (other === undefined) first.set(key, i);
      else parents[rootOf(i)] = rootOf(other);
    }
  });
  const groups = new Map<number, Marked[]>();
  books.forEach((book, i) => {
    const group = groups.get(rootOf(i));
    if (group) group.push(book);
    else groups.set(rootOf(i), [book]);
  });
  return [...groups.values()];
}

/**
 * The books of one title that are one. Those with authors are grouped first, by a name or an address.
 * One without authors then joins the only group that shares an address with it, or a host where no
 * group shares an address, so that it never makes one of two. In this way the order of the books does
 * not matter.
 */
function groupsOfTitle(books: Marked[]): Marked[][] {
  const groups = joined(
    books.filter(({ book }) => book.authors.length > 0),
    ({ names, addresses }) => [...names.map((name) => `by ${name}`), ...addresses],
  );
  // The group of each address and host, or `null` where there is more than one.
  const found = new Map<string, Marked[] | null>();
  for (const group of groups) {
    for (const { addresses, hosts } of group) {
      for (const key of [...addresses, ...hosts]) {
        found.set(key, found.has(key) && found.get(key) !== group ? null : group);
      }
    }
  }
  const groupsAt = (keys: string[]) => {
    const at = new Set(keys.map((key) => found.get(key)));
    at.delete(undefined);
    return at;
  };
  const alone: Marked[] = [];
  for (const one of books.filter(({ book }) => book.authors.length === 0)) {
    let matching = groupsAt(one.addresses);
    // A host can hold many books, so it counts only where no address says which.
    if (matching.size === 0) matching = groupsAt(one.hosts);
    const [group] = matching;
    if (matching.size === 1 && group) group.push(one);
    else alone.push(one);
  }
  return [...groups, ...joined(alone, ({ addresses, hosts }) => [...addresses, ...hosts])];
}

function groupsOf(books: Book[]): Marked[][] {
  const titles = new Map<string, Marked[]>();
  for (const book of books) {
    const one = marked(book);
    // A title of punctuation only says nothing, so such a book stays alone.
    const key = one.title || book.id;
    const list = titles.get(key);
    if (list) list.push(one);
    else titles.set(key, [one]);
  }
  return [...titles.values()].flatMap(groupsOfTitle);
}

/** Whether a listing is one that was removed. */
function removedBy(excluded: ReadonlySet<Excluded>) {
  const ids = new Set<string>();
  /** By the title, the wide names of each entry for it */
  const titles = new Map<string, string[][]>();
  for (const entry of excluded) {
    if (typeof entry === "string") ids.add(entry);
    else if (titleKey(entry.title)) {
      const names = entry.author === undefined ? [] : wideNamesIn(entry.author);
      titles.set(titleKey(entry.title), [...(titles.get(titleKey(entry.title)) ?? []), names]);
    }
  }
  return ({ book, title }: Marked) => {
    if (ids.has(book.id)) return true;
    const entries = titles.get(title);
    if (!entries) return false;
    const names = book.authors.flatMap(wideNamesIn);
    // Without a name on one side they cannot be told apart, so the book is removed.
    return entries.some(
      (wanted) => wanted.length === 0 || names.length === 0 || wanted.some((name) => names.includes(name)),
    );
  };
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

/** Each book once, sorted by id. A group with a removed listing is left out whole. */
export function mergeBooks(books: Book[], excluded: ReadonlySet<Excluded>): Book[] {
  const removed = removedBy(excluded);
  return groupsOf(books)
    .filter((group) => !group.some(removed))
    .map((group) => oneOf(group.map(({ book }) => book)))
    .sort(byId);
}
