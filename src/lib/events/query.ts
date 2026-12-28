// What the page shows, as it stands in the address, which anyone can type into.
import { eventKinds, type EventKind } from "./types";

export const facets = ["topic", "format", "country", "city", "language", "price", "organizer", "provider", "source"] as const;
export type Facet = (typeof facets)[number];
/** The filters that are offered. The others still filter what an older address names. */
export const menuFacets = facets.filter((facet) => facet !== "city" && facet !== "organizer");
export const columns = ["date", "title", "kind", "topic", "format", "place", "source", "price"] as const;
export type Column = (typeof columns)[number];
/** A language has no column of its own and can be sorted too. */
export const sorts = [...columns, "language"] as const;
export type Sort = (typeof sorts)[number];
export const pageSizes = [25, 50, 100] as const;
export const places = ["online", "region", "europe"] as const;
export const periods = ["today", "week", "month"] as const;
/** The value of a filter for events of which it is not known. */
export const notStated = "-";

const longestText = 100;
const mostValues = 100;
const mostPicks = 30;
const eventId = /^[a-z0-9-]{1,60}$/;
/** `${sourceId}-${12 characters}`, such as dev-events-0123456789ab. */
const openId = /^(?=.{14,60}$)[a-z]+(?:-[a-z]+)*-[0-9a-f]{12}$/;

export interface Query {
  kind: EventKind | null;
  text: string;
  /** Any of the values of one filter, and all of the filters that have some. */
  selected: Partial<Record<Facet, string[]>>;
  /** Quick choices of where. They add up with the chosen countries: together they are the place. */
  where: (typeof places)[number][];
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
  /** Ids of picked events. While there are some, they are the list, and no filter applies. */
  pick: string[];
  /** The events that the visitor keeps are the list, and no filter applies. */
  saved: boolean;
  /** The id of the event whose panel is open. */
  open: string | null;
}

export const defaultQuery: Query = {
  kind: null,
  text: "",
  selected: {},
  where: [],
  when: null,
  from: null,
  to: null,
  past: false,
  sort: "date",
  descending: false,
  page: 1,
  size: 25,
  pick: [],
  saved: false,
  open: null,
};

/** The latest of the past events are the ones that one looks for. */
export const descendingByDefault = (sort: Sort, past: boolean) => past && sort === "date";

/** What going to the past events, or back, changes: the other list has its own natural order. */
export const listChange = (past: boolean): Partial<Query> => ({ past, when: null, sort: "date", descending: past });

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
  const known = oneOf(sorts, params.get("sort"));
  const sort = known ?? "date";
  // A direction goes with its column: without that column it says nothing.
  const direction = known || !params.has("sort") ? oneOf(["asc", "desc"] as const, params.get("dir")) : null;
  const page = params.get("page") ?? "";
  const from = day(params.get("from"));
  const to = day(params.get("to"));
  const open = params.get("event") ?? "";
  return {
    kind: oneOf(eventKinds, params.get("kind")),
    text: (params.get("text") ?? "").slice(0, longestText),
    selected,
    where: places.filter((place) => params.getAll("where").includes(place)),
    // The quick periods count from today, so the past has none.
    when: from || to || past ? null : oneOf(periods, params.get("when")),
    from,
    to,
    past,
    sort,
    descending: direction ? direction === "desc" : descendingByDefault(sort, past),
    page: /^[1-9]\d{0,5}$/.test(page) ? Number(page) : 1,
    size: pageSizes.find((size) => String(size) === params.get("size")) ?? 25,
    pick: [...new Set(params.getAll("pick").filter((id) => eventId.test(id)))].slice(0, mostPicks),
    // An address that names both was made by hand: the picks are shown.
    saved: params.get("saved") === "1" && !params.getAll("pick").some((id) => eventId.test(id)),
    open: openId.test(open) ? open : null,
  };
}

/** "?…", or nothing for the default. */
export function toSearch(query: Query): string {
  const params = new URLSearchParams();
  const set = (name: string, value: string | null) => value && params.set(name, value);
  set("kind", query.kind);
  set("text", query.text);
  for (const facet of facets) for (const value of query.selected[facet] ?? []) params.append(facet, value);
  for (const place of query.where) params.append("where", place);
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
  for (const id of query.pick) params.append("pick", id);
  if (query.saved) params.set("saved", "1");
  set("event", query.open);
  return params.size ? `?${params}` : "";
}

/**
 * The query after a change. Every change goes back to the first page and closes the panel, unless it
 * says otherwise; one of the panel alone leaves the list where it is.
 */
export function changedQuery(query: Query, next: Partial<Query>): Query {
  return { ...query, page: "open" in next ? query.page : 1, open: null, ...next };
}

/** What is wrong with the chosen days, if anything: such a range can hold nothing. */
export function dateProblem({ from, to, past }: Query, today: string): "to-before-from" | "past-dates" | null {
  if (from && to && to < from) return "to-before-from";
  return !past && to && to < today ? "past-dates" : null;
}

/** Without any filter, in the same order and on pages of the same size. */
export function clearedQuery({ sort, descending, size, past }: Query): Query {
  // The order of the past by date belongs to the past, which is left too.
  const turned = past && sort === "date" ? descendingByDefault(sort, false) : descending;
  return { ...defaultQuery, sort, descending: turned, size };
}

/** What narrows the list. The order and the pages do not. */
const filtering = ["kind", "text", "selected", "where", "when", "from", "to", "past"] as const;

/** A change of a filter leaves the views too, unless it says what is shown, and each view the other. */
export function viewsLeft(next: Partial<Query>): Partial<Query> {
  if (next.pick?.length) return { ...next, saved: false };
  if (next.saved) return { ...next, pick: [] };
  const says = "pick" in next || "saved" in next;
  return !says && filtering.some((name) => name in next) ? { ...next, pick: [], saved: false } : next;
}
