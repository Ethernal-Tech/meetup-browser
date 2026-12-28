// What the Library shows, as it stands in the address, which anyone can type into.
import { groupOf, type TopicId } from "../events/topics";
import type { BookLink } from "./types";

export const bookFormats = ["pdf", "ebook", "online"] as const;
export const bookSorts = ["rating", "year", "title"] as const;

export interface BookQuery {
  text: string;
  topic: TopicId[];
  format: BookLink["kind"][];
  sort: (typeof bookSorts)[number];
  page: number;
}

export const defaultBookQuery: BookQuery = { text: "", topic: [], format: [], sort: "rating", page: 1 };

const longestText = 100;

export function parseBooks(params: URLSearchParams): BookQuery {
  const page = params.get("page") ?? "";
  return {
    text: (params.get("text") ?? "").slice(0, longestText),
    topic: [...new Set(params.getAll("topic"))].filter((id): id is TopicId => groupOf(id) !== null),
    format: bookFormats.filter((format) => params.getAll("format").includes(format)),
    sort: bookSorts.find((sort) => sort === params.get("sort")) ?? "rating",
    page: /^[1-9]\d{0,5}$/.test(page) ? Number(page) : 1,
  };
}

/** "?…", or nothing for the default. */
export function booksSearch({ text, topic, format, sort, page }: BookQuery): string {
  const params = new URLSearchParams();
  if (text) params.set("text", text);
  for (const one of topic) params.append("topic", one);
  for (const one of format) params.append("format", one);
  if (sort !== "rating") params.set("sort", sort);
  if (page > 1) params.set("page", String(page));
  return params.size ? `?${params}` : "";
}

/** Every change goes back to the first page, unless it says otherwise. */
export const changedBooks = (query: BookQuery, next: Partial<BookQuery>): BookQuery => ({ ...query, page: 1, ...next });
