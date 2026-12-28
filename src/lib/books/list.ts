// The filters and the order of the books. All in the browser.
import { linkOf } from "../events/link";
import { wordsOf } from "../events/list";
import { topicGroups, type TopicGroup, type TopicId } from "../events/topics";
import type { BookQuery } from "./query";
import type { Book } from "./types";

/** With only the links that may be followed, and without the books that have none. */
export function followable(books: readonly Book[]): Book[] {
  return books.flatMap((book) => {
    const links = book.links.filter(({ url }) => linkOf(url));
    return links.length > 0 ? [{ ...book, links, page: (book.page && linkOf(book.page)) || null }] : [];
  });
}

const collator = new Intl.Collator("en", { sensitivity: "base", numeric: true });
const byTitle = (a: Book, b: Book) => collator.compare(a.title, b.title) || (a.id < b.id ? -1 : 1);

/** A rating or a year that is not known is after every known one. */
const orders: Record<BookQuery["sort"], (a: Book, b: Book) => number> = {
  rating: (a, b) => (b.rating ?? -1) - (a.rating ?? -1) || b.reviews - a.reviews || byTitle(a, b),
  year: (a, b) => (b.year ?? 0) - (a.year ?? 0) || byTitle(a, b),
  title: byTitle,
};

/** All that the filters leave, in the order of the query. The page of the query is not applied. */
export function listBooks(books: readonly Book[], { text, topic, format, sort }: BookQuery): Book[] {
  // Each word starts a word of the title or of an author; a single letter is a word of its own.
  const wanted = wordsOf(text).trim().split(" ").filter(Boolean);
  return followable(books)
    .filter((book) => {
      if (topic.length > 0 && !book.topics.some((one) => topic.includes(one))) return false;
      if (format.length > 0 && !book.links.some(({ kind }) => format.includes(kind))) return false;
      if (wanted.length === 0) return true;
      const words = wordsOf([book.title, ...book.authors].join(" "));
      return wanted.every((word) => words.includes(word.length > 1 ? ` ${word}` : ` ${word} `));
    })
    .sort(orders[sort]);
}

/** The topics that some book has, in the groups and the order of the filters of the events. */
export function offeredTopics(books: readonly Book[]): { name: string; topics: TopicId[] }[] {
  const had = new Set<string>(books.flatMap((book) => book.topics));
  return (Object.keys(topicGroups) as TopicGroup[]).flatMap((group) => {
    const { name, topics } = topicGroups[group];
    const offered = (Object.keys(topics) as TopicId[]).filter((id) => had.has(id));
    return offered.length > 0 ? [{ name, topics: offered }] : [];
  });
}
