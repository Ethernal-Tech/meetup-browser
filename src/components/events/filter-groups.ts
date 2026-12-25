// What the menu of each column holds, in the order of the columns. The headers and the panel of a
// narrow screen both draw from it.
import type { Clock } from "@/lib/events/list";
import type { Column, Facet, Query } from "@/lib/events/query";
import type { MergedEvent } from "@/lib/events/types";

export const columnNames: Record<Column, string> = {
  date: "When",
  title: "Event",
  kind: "Type",
  topic: "Topics",
  format: "Format",
  place: "Place",
  source: "Source",
  price: "Price",
};

export const eventsCount = (count: number) => `${count} ${count === 1 ? "event" : "events"}`;

/** The days, the places, or the values of one filter. */
export type Part = "time" | "places" | Facet;

/** The kind of an event has no menu: the tabs above the table choose it. */
export const filterGroups: readonly { column: Column; parts: readonly Part[] }[] = [
  { column: "date", parts: ["time"] },
  { column: "title", parts: ["language"] },
  { column: "topic", parts: ["topic"] },
  { column: "format", parts: ["format"] },
  { column: "place", parts: ["places", "country"] },
  { column: "source", parts: ["source", "provider"] },
  { column: "price", parts: ["price"] },
];

export const partsOf = (column: Column) => filterGroups.find((group) => group.column === column)?.parts;

/** Whether something of the part is chosen. */
export function isChosen(query: Query, part: Part): boolean {
  if (part === "time") return query.past || query.when !== null || query.from !== null || query.to !== null;
  if (part === "places") return query.where.length > 0;
  return (query.selected[part]?.length ?? 0) > 0;
}

/** What the filters need to show what they hold. */
export interface Filtering {
  events: MergedEvent[];
  query: Query;
  clock: Clock;
  /** `replace` keeps one entry in the history for a whole word or day. */
  change: (next: Partial<Query>, replace?: boolean) => void;
}
