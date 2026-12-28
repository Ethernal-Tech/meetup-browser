"use client";

import { CalendarButton } from "@/components/events/calendar-button";
import { linkOf } from "@/lib/events/link";
import { idsOf, localDay, placeText, whenText } from "@/lib/events/list";
import type { MergedEvent } from "@/lib/events/types";

/** The picked events with their reasons. All but the reason comes from the data of the site. */
export function PickList({
  picks,
  events,
  zone,
}: {
  picks: readonly { id: string; why: string }[];
  events: readonly MergedEvent[];
  zone: string;
}) {
  const found = picks
    .flatMap(({ id, why }) => {
      const event = events.find((one) => idsOf(one).includes(id));
      if (!event) return [];
      // The days as the list shows them.
      const first = localDay(event.startsAt, zone);
      return [{ event, why, first, last: event.endsAt ? localDay(event.endsAt, zone) : first }];
    })
    .sort((a, b) => a.first.localeCompare(b.first));

  return (
    <div className="flex flex-col items-start gap-2">
      <ol className="flex flex-col gap-2 self-stretch">
        {found.map(({ event, why, first, last }) => {
          const together = found.filter((other) => other.event !== event && other.first <= last && first <= other.last);
          return (
            <li key={event.id} className="flex flex-col gap-1 border border-line p-3 [overflow-wrap:anywhere]">
              <span className="text-sm">{whenText(event, zone)}</span>
              <a
                href={linkOf(event.url)}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-link underline-offset-2 hover:underline"
              >
                {event.title}
                {linkOf(event.url) && (
                  <>
                    <span aria-hidden> ↗</span>
                    <span className="sr-only"> (opens in a new tab)</span>
                  </>
                )}
              </a>
              {placeText(event) && <span className="text-sm text-muted">{placeText(event)}</span>}
              {why && <span>{why}</span>}
              {together.length > 0 && (
                <span className="text-sm font-semibold">
                  Same days as {together.map((other) => other.event.title).join(", ")}
                </span>
              )}
            </li>
          );
        })}
      </ol>
      {found.length > 0 && <CalendarButton events={found.map(({ event }) => event)} label="Add to calendar" />}
    </div>
  );
}
