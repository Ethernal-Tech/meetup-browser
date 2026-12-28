// What the menu of each column holds, in the order of the columns. The headers and the panel of a
// narrow screen both draw from it.
import { chosenFilters, type Chosen, type Clock } from "@/lib/events/list";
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

const choicesOf = (part: Part): Chosen["of"][] =>
  part === "time" ? ["when", "from", "to"] : part === "places" ? ["where"] : [part];

/** What is chosen in one group, said shortly, to stand after its name. Empty when nothing is. */
export function chosenText(query: Query, parts: readonly Part[]): string {
  const wanted = parts.flatMap(choicesOf);
  const texts = chosenFilters(query)
    .filter(({ of }) => wanted.includes(of))
    // The two ends of a range keep their words, which tell them apart.
    .map(({ of, label }) => (of === "from" || of === "to" ? label : label.slice(label.indexOf(": ") + 2)));
  if (parts.includes("time") && query.past) texts.unshift("Past");
  return texts.join(", ");
}

/** What the filters need to show what they hold. */
export interface Filtering {
  events: MergedEvent[];
  query: Query;
  clock: Clock;
  /** `replace` keeps one entry in the history for a whole word or day. */
  change: (next: Partial<Query>, replace?: boolean) => void;
  /** Opens the chat about an event. */
  askAbout?: (event: MergedEvent) => void;
}
