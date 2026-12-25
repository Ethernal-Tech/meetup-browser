// What the page shows, as it stands in the address, which anyone can type into.
import { eventKinds, type EventKind } from "./types";

export const facets = ["topic", "format", "country", "city", "language", "price", "organizer", "provider", "source"] as const;
export type Facet = (typeof facets)[number];
export const columns = ["date", "title", "kind", "topic", "format", "place", "organizer", "source", "price"] as const;
export type Column = (typeof columns)[number];
/** What has no column of its own can be sorted too: everything that is filtered. */
export const sorts = [...columns, "language", "provider"] as const;
export type Sort = (typeof sorts)[number];
export const pageSizes = [25, 50, 100] as const;
export const places = ["online", "region", "europe"] as const;
export const periods = ["today", "week", "month"] as const;
/** The value of a filter for events of which it is not known. */
export const notStated = "-";

const longestText = 100;
const mostValues = 100;

export interface Query {
  kind: EventKind | null;
  text: string;
  /** Any of the values of one filter, and all of the filters that have some. */
  selected: Partial<Record<Facet, string[]>>;
  /** A quick choice of where. */
  where: (typeof places)[number] | null;
  when: (typeof periods)[number] | null;
  /** YYYY-MM-DD. A range of days takes the place of `when`. */
  from: string | null;
  to: string | null;
  /** The events that are over instead of those to come. */
  past: boolean;
  sort: Sort;
  descending: boolean;
  page: number;
  size: (typeof pageSizes)[number];
}

export const defaultQuery: Query = {
  kind: null,
  text: "",
  selected: {},
  where: null,
  when: null,
  from: null,
  to: null,
  past: false,
  sort: "date",
  descending: false,
  page: 1,
  size: 25,
};

/** The latest of the past events are the ones that one looks for. */
export const descendingByDefault = (sort: Sort, past: boolean) => past && sort === "date";

const oneOf = <T extends string>(allowed: readonly T[], value: string | null): T | null =>
  allowed.find((one) => one === value) ?? null;

function day(value: string | null): string | null {
  if (!value || !/^20\d\d-\d\d-\d\d$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value) ? value : null;
}

export function parseQuery(params: URLSearchParams): Query {
  const selected: Query["selected"] = {};
  for (const facet of facets) {
    const values = [...new Set(params.getAll(facet).map((value) => value.slice(0, 200)))].filter(Boolean);
    if (values.length > 0) selected[facet] = values.slice(0, mostValues);
  }
  const past = params.get("past") === "1";
  const sort = oneOf(sorts, params.get("sort")) ?? "date";
  const direction = oneOf(["asc", "desc"] as const, params.get("dir"));
  const page = params.get("page") ?? "";
  const from = day(params.get("from"));
  const to = day(params.get("to"));
  return {
    kind: oneOf(eventKinds, params.get("kind")),
    text: (params.get("text") ?? "").slice(0, longestText),
    selected,
    where: oneOf(places, params.get("where")),
    // The quick periods count from today, so the past has none.
    when: from || to || past ? null : oneOf(periods, params.get("when")),
    from,
    to,
    past,
    sort,
    descending: direction ? direction === "desc" : descendingByDefault(sort, past),
    page: /^[1-9]\d{0,5}$/.test(page) ? Number(page) : 1,
    size: pageSizes.find((size) => String(size) === params.get("size")) ?? 25,
  };
}

/** "?…", or nothing for the default. */
export function toSearch(query: Query): string {
  const params = new URLSearchParams();
  const set = (name: string, value: string | null) => value && params.set(name, value);
  set("kind", query.kind);
  set("text", query.text);
  for (const facet of facets) for (const value of query.selected[facet] ?? []) params.append(facet, value);
  set("where", query.where);
  set("when", query.when);
  set("from", query.from);
  set("to", query.to);
  if (query.past) params.set("past", "1");
  if (query.sort !== "date") params.set("sort", query.sort);
  if (query.descending !== descendingByDefault(query.sort, query.past)) {
    params.set("dir", query.descending ? "desc" : "asc");
  }
  if (query.page > 1) params.set("page", String(query.page));
  if (query.size !== 25) params.set("size", String(query.size));
  return params.size ? `?${params}` : "";
}
