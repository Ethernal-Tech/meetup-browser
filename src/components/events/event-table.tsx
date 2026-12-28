"use client";

import { Robot } from "@/components/chat/ask-button";
import { hasDetails } from "@/lib/events/details";
import { formatNames, kindNames, labelOf, priceNames, sortWords, sourceName } from "@/lib/events/labels";
import { worthReading } from "@/lib/events/description";
import { linkOf } from "@/lib/events/link";
import { idsOf, localDay, onNow, placeText, whenText } from "@/lib/events/list";
import { mapsUrl } from "@/lib/events/maps";
import { columns, descendingByDefault, sorts, type Column, type Query, type Sort } from "@/lib/events/query";
import { topics } from "@/lib/events/topics";
import type { MergedEvent } from "@/lib/events/types";
import { ColumnMenu } from "./column-menu";
import { columnNames, partsOf, type Filtering } from "./filter-groups";
import { StarButton } from "./star-button";

const sortNames: Record<Sort, string> = { ...columnNames, language: "Language" };

/** Shares of the width, so that no long word of a source can stretch the table. */
const widths: Record<Column, string> = {
  date: "w-[12%]",
  title: "w-[26%]",
  kind: "w-[8%]",
  topic: "w-[14%]",
  format: "w-[9%]",
  place: "w-[12%]",
  source: "w-[12%]",
  price: "w-[7%]",
};

const Missing = () => (
  <>
    <span aria-hidden className="text-muted">
      –
    </span>
    <span className="sr-only">Not stated</span>
  </>
);

/** One cell. A card has its own lines, so it shows only those that are named for it. */
function Cell({ card = false, children }: { card?: boolean; children: React.ReactNode }) {
  const onCard = card && children !== null ? "" : "max-xl:hidden";
  return (
    <td className={`align-top break-words xl:px-2 xl:py-3 ${onCard}`}>
      <span className="min-w-0">{children ?? <Missing />}</span>
    </td>
  );
}

/** What an event says of itself under its title. */
const notesOf = ({ organizer, language }: MergedEvent) =>
  [organizer, language && labelOf("language", language)].filter(Boolean).join(" · ");

export const sourcesOf = ({ sourceId, alsoIn }: MergedEvent) => [sourceId, ...alsoIn].map(sourceName).join(", ");

/** The grey line of a card, which has no column for the sources. */
const cardNotes = (event: MergedEvent) => [notesOf(event), sourcesOf(event)].filter(Boolean).join(" · ");

export const topicsOf = ({ topics: of }: MergedEvent) => (of?.length ? of.map((topic) => topics[topic]).join(", ") : null);

/** The third line of a card: the type, the topics, and what else adds something. */
const summaryOf = (event: MergedEvent) =>
  [
    kindNames[event.kind],
    topicsOf(event),
    event.format === "hybrid" && formatNames.hybrid,
    event.price !== "unknown" && priceNames[event.price],
  ]
    .filter(Boolean)
    .join(" · ");

/** The place, which opens in Google Maps when it is one. */
export function Place({ event, withVenue = false }: { event: MergedEvent; withVenue?: boolean }) {
  const place = [withVenue && event.venue, placeText(event)].filter(Boolean).join(", ");
  const map = mapsUrl(event);
  if (!place || !map) return place;
  return (
    <a
      href={map}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`${place}, open in Google Maps (opens in a new tab)`}
      className="text-link underline-offset-2 [overflow-wrap:anywhere] hover:underline"
    >
      {place}
      {/* The space does not break, so that the arrow never stands on a line of its own. */}
      <span aria-hidden>{"\u00a0↗"}</span>
    </a>
  );
}

function sorted(query: Query, column: Column): Partial<Query> {
  const descending = query.sort === column ? !query.descending : descendingByDefault(column, query.past);
  return { sort: column, descending };
}

export function EventTable({
  events,
  filtering,
  priced,
  saved,
  star,
}: {
  events: MergedEvent[];
  filtering: Filtering;
  /** The ids of the saved events. */
  saved: ReadonlySet<string>;
  star: (event: MergedEvent) => void;
  /** Whether any event states a price; a column of dashes says nothing. */
  priced: boolean;
}) {
  const { query, clock, change, askAbout } = filtering;
  const shown = columns.filter((column) => column !== "price" || priced);

  return (
    <>
      {/* Nothing to put in order without events. */}
      <label className={`flex-wrap items-center gap-2 xl:hidden ${events.length > 0 ? "flex" : "hidden"}`}>
        Sort by
        <select
          className="field max-w-full min-w-0"
          value={`${query.sort}:${query.descending ? "desc" : "asc"}`}
          onChange={(event) => {
            const [sort, direction] = event.target.value.split(":");
            change({ sort: sort as Sort, descending: direction === "desc" });
          }}
        >
          {sorts
            .filter((sort) => sort !== "price" || priced)
            .flatMap((sort) =>
              sortWords[sort].map((words, index) => (
                <option key={`${sort}${index}`} value={`${sort}:${index ? "desc" : "asc"}`}>
                  {sortNames[sort]}: {words}
                </option>
              )),
            )}
        </select>
      </label>

      <table className="w-full border-collapse text-left max-xl:block xl:table-fixed xl:text-sm">
        <caption className="sr-only">
          {query.saved ? "My list" : query.pick.length > 0 ? "Picked events" : query.past ? "Past events" : "Events to come"}
        </caption>
        <thead className="max-xl:hidden">
          <tr>
            {shown.map((column) => (
              <th
                key={column}
                scope="col"
                aria-label={columnNames[column]}
                // Stays in sight, and an open menu lies over the headers beside it.
                className={`sticky top-0 z-10 bg-page px-2 py-1 font-semibold shadow-[inset_0_-1px_0_var(--ink)] has-[details[open]]:z-20 ${widths[column]}`}
                aria-sort={query.sort === column ? (query.descending ? "descending" : "ascending") : undefined}
              >
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    className="flex min-h-10 cursor-pointer items-center gap-1 text-left hover:text-link"
                    onClick={() => change(sorted(query, column))}
                  >
                    {columnNames[column]}
                  </button>
                  {partsOf(column) && <ColumnMenu column={column} filtering={filtering} />}
                  {/* Last, so that it comes and goes without moving the funnel and its menu. */}
                  {/* Hidden from a screen reader: the button with the name does the same. */}
                  {query.sort === column && (
                    <span aria-hidden className="cursor-pointer py-2" onClick={() => change(sorted(query, column))}>
                      {query.descending ? "↓" : "↑"}
                    </span>
                  )}
                </div>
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
              <Cell card>
                {whenText(event, clock.zone)}
                {onNow(event, clock) && <span className="block text-sm font-semibold">On now</span>}
              </Cell>
              <td className="align-top break-words max-xl:order-first xl:px-2 xl:py-3">
                <StarButton
                  title={event.title}
                  saved={idsOf(event).some((id) => saved.has(id))}
                  onClick={() => star(event)}
                />
                {/* Not on an event that is over: the chat has the upcoming ones only. */}
                {askAbout && localDay(event.endsAt ?? event.startsAt, clock.zone) >= clock.today && (
                  <button
                    type="button"
                    className="chip chip-icon float-right ml-2"
                    aria-label={`Ask AI about ${event.title}`}
                    title={`Ask AI about ${event.title}`}
                    onClick={() => askAbout(event)}
                  >
                    <Robot size={20} />
                  </button>
                )}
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
                {worthReading(event.description, event.title) && (
                  <span className="line-clamp-2 text-sm text-muted [overflow-wrap:anywhere]">{event.description}</span>
                )}
                {/* A wide screen has a column for the source, a card has this line. */}
                <span className="block text-sm text-muted [overflow-wrap:anywhere] max-xl:hidden">{notesOf(event)}</span>
                <span className="block text-sm text-muted [overflow-wrap:anywhere] xl:hidden">{cardNotes(event)}</span>
                {hasDetails(event) && (
                  <button
                    type="button"
                    // The panel gives the focus back to it.
                    data-details={event.id}
                    aria-label={`Details: ${event.title}`}
                    className="min-h-10 cursor-pointer text-link underline underline-offset-2"
                    onClick={() => change({ open: event.id })}
                  >
                    Details
                  </button>
                )}
              </td>
              <Cell>{kindNames[event.kind]}</Cell>
              <Cell>{topicsOf(event)}</Cell>
              <Cell>{event.format === "unknown" ? null : formatNames[event.format]}</Cell>
              <Cell card>{placeText(event) && <Place event={event} />}</Cell>
              <Cell>{sourcesOf(event)}</Cell>
              {priced && <Cell>{event.price === "unknown" ? null : priceNames[event.price]}</Cell>}
              <td className="break-words xl:hidden">{summaryOf(event)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
