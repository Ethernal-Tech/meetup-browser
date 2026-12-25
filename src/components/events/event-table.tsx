"use client";

import { formatNames, kindNames, labelOf, priceNames, sourceName } from "@/lib/events/labels";
import { onNow, placeText, whenText, type Clock } from "@/lib/events/list";
import { columns, descendingByDefault, sorts, type Column, type Query, type Sort } from "@/lib/events/query";
import { topics } from "@/lib/events/topics";
import type { MergedEvent } from "@/lib/events/types";

const columnNames: Record<Column, string> = {
  date: "When",
  title: "Event",
  kind: "Type",
  topic: "Topics",
  format: "Format",
  place: "Place",
  organizer: "Organizer",
  source: "Source",
  price: "Price",
};
const sortNames: Record<Sort, string> = { ...columnNames, language: "Language", provider: "Event page" };

/** Shares of the width, so that no long word of a source can stretch the table. */
const widths: Record<Column, string> = {
  date: "w-[11%]",
  title: "w-[21%]",
  kind: "w-[8.5%]",
  topic: "w-[13%]",
  format: "w-[7.5%]",
  place: "w-[11%]",
  organizer: "w-[11%]",
  source: "w-[11%]",
  price: "w-[6%]",
};

/** The files are ours, but an address must never run a script. */
const linkOf = (url: string) => (/^https?:\/\//i.test(url) ? url : undefined);

const Missing = () => (
  <>
    <span aria-hidden className="text-muted">
      –
    </span>
    <span className="sr-only">Not stated</span>
  </>
);

/**
 * One cell. On a narrow screen it is a line of a card, with the name of its column, and a card has no
 * line for what is not stated.
 */
function Cell({ column, children }: { column: Column; children: React.ReactNode }) {
  const shown = children === null ? "max-xl:hidden" : "max-xl:flex";
  return (
    <td
      data-label={columnNames[column]}
      className={`align-top break-words max-xl:gap-3 max-xl:before:w-24 max-xl:before:shrink-0 max-xl:before:text-muted max-xl:before:content-[attr(data-label)] xl:px-2 xl:py-3 ${shown}`}
    >
      <span className="min-w-0">{children ?? <Missing />}</span>
    </td>
  );
}

/** What an event says of itself under its title. */
const notesOf = ({ provider, language }: MergedEvent) =>
  [provider && `Page on ${provider}`, language && labelOf("language", language)].filter(Boolean).join(" · ");

function sorted(query: Query, column: Column): Partial<Query> {
  const descending = query.sort === column ? !query.descending : descendingByDefault(column, query.past);
  return { sort: column, descending };
}

export function EventTable({
  events,
  query,
  clock,
  priced,
  change,
}: {
  events: MergedEvent[];
  query: Query;
  clock: Clock;
  /** Whether any event states a price; a column of dashes says nothing. */
  priced: boolean;
  change: (next: Partial<Query>) => void;
}) {
  const shown = columns.filter((column) => column !== "price" || priced);

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-2">
          Sort by
          <select
            className="field"
            value={query.sort}
            onChange={(event) => {
              const sort = event.target.value as Sort;
              change({ sort, descending: descendingByDefault(sort, query.past) });
            }}
          >
            {sorts
              .filter((sort) => sort !== "price" || priced)
              .map((sort) => (
                <option key={sort} value={sort}>
                  {sortNames[sort]}
                </option>
              ))}
          </select>
        </label>
        <button type="button" className="chip" onClick={() => change({ descending: !query.descending })}>
          {query.descending ? "Descending ↓" : "Ascending ↑"}
        </button>
      </div>

      <table className="w-full border-collapse text-left max-xl:block xl:table-fixed xl:text-sm">
        <caption className="sr-only">{query.past ? "Past events" : "Events to come"}</caption>
        <thead className="max-xl:hidden">
          <tr className="border-b border-ink">
            {shown.map((column) => (
              <th
                key={column}
                scope="col"
                className={`px-2 py-1 font-semibold ${widths[column]}`}
                aria-sort={query.sort === column ? (query.descending ? "descending" : "ascending") : undefined}
              >
                <button
                  type="button"
                  className="flex min-h-10 cursor-pointer items-center gap-1 text-left hover:text-link"
                  onClick={() => change(sorted(query, column))}
                >
                  {columnNames[column]}
                  <span aria-hidden className="w-3">
                    {query.sort === column ? (query.descending ? "↓" : "↑") : ""}
                  </span>
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="max-xl:grid max-xl:gap-3 md:max-xl:grid-cols-2">
          {events.map((event) => (
            <tr
              key={event.id}
              className="border-line max-xl:flex max-xl:min-w-0 max-xl:flex-col max-xl:gap-1 max-xl:border max-xl:bg-surface max-xl:p-4 xl:border-b"
            >
              <Cell column="date">
                {whenText(event, clock.zone)}
                {onNow(event, clock) && <span className="block text-sm font-semibold">On now</span>}
              </Cell>
              <td className="align-top break-words max-xl:order-first xl:px-2 xl:py-3">
                <a
                  href={linkOf(event.url)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-link underline-offset-2 [overflow-wrap:anywhere] hover:underline"
                >
                  <span data-title>{event.title}</span>
                  {linkOf(event.url) && (
                    <>
                      <span aria-hidden> ↗</span>
                      <span className="sr-only"> (opens in a new tab)</span>
                    </>
                  )}
                </a>
                {event.description && (
                  <span className="line-clamp-2 text-sm text-muted [overflow-wrap:anywhere]">{event.description}</span>
                )}
                {notesOf(event) && <span className="block text-sm text-muted">{notesOf(event)}</span>}
              </td>
              <Cell column="kind">{kindNames[event.kind]}</Cell>
              <Cell column="topic">
                {event.topics?.length ? event.topics.map((topic) => topics[topic]).join(", ") : null}
              </Cell>
              <Cell column="format">{event.format === "unknown" ? null : formatNames[event.format]}</Cell>
              <Cell column="place">{placeText(event)}</Cell>
              <Cell column="organizer">{event.organizer}</Cell>
              <Cell column="source">{[event.sourceId, ...event.alsoIn].map(sourceName).join(", ")}</Cell>
              {priced && <Cell column="price">{event.price === "unknown" ? null : priceNames[event.price]}</Cell>}
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
