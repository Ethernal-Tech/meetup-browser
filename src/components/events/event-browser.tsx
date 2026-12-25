"use client";

import { useMemo, useState } from "react";
import { dayOf, listOf, pageOf, type Clock } from "@/lib/events/list";
import { defaultQuery, pageSizes, type Query } from "@/lib/events/query";
import { EventTable } from "./event-table";
import { Filters } from "./filters";
import { useEvents } from "./use-events";
import { useQuery } from "./use-query";

/** The list with its filters. What it shows stands in the address. */
export function EventBrowser() {
  const [query, change] = useQuery();
  const [upcoming, retryUpcoming] = useEvents("events", true);
  const [past, retryPast] = useEvents("past", query.past);
  // Only in the browser is the visitor's zone known, and the page was built on another day.
  const [clock] = useState<Clock | null>(() => {
    if (typeof window === "undefined") return null;
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return { zone, today: dayOf(new Date(), zone) };
  });

  // An event can be over for the visitor before the next refresh moves it.
  const events = useMemo(() => {
    if (upcoming.state !== "ready") return null;
    if (!query.past) return upcoming.events;
    return past.state === "ready" ? [...past.events, ...upcoming.events] : null;
  }, [upcoming, past, query.past]);
  const found = useMemo(() => (events && clock ? listOf(events, query, clock) : null), [events, query, clock]);

  if (upcoming.state === "failed" || (query.past && past.state === "failed")) {
    return (
      <div role="alert" className="flex flex-wrap items-center gap-4">
        <p>The events could not be loaded.</p>
        <button type="button" className="btn" onClick={upcoming.state === "failed" ? retryUpcoming : retryPast}>
          Try again
        </button>
      </div>
    );
  }
  if (!events || !found || !clock || upcoming.state !== "ready") return <p role="status">Loading events…</p>;

  const page = pageOf(found, query);
  const turn = (number: number) => {
    change({ page: number });
    document.getElementById("events")?.scrollIntoView();
  };

  return (
    <div className="flex flex-col gap-4">
      <Filters events={events} query={query} clock={clock} change={change} />

      <div id="events" className="flex flex-wrap items-center justify-between gap-2 scroll-mt-4">
        <p role="status" className="font-semibold">
          {page.total === 0 ? "No events" : `${page.from}–${page.to} of ${page.total} events`}
        </p>
        <p className="text-sm text-muted">
          Times are in your zone ({clock.zone}). Updated {dayOf(new Date(upcoming.readAt), clock.zone)}.
        </p>
      </div>

      {page.total === 0 ? (
        <div className="border border-line p-6">
          <p>Nothing matches these filters.</p>
          <button type="button" className="btn mt-4" onClick={() => change({ ...defaultQuery, size: query.size })}>
            Clear all filters
          </button>
        </div>
      ) : (
        <>
          <EventTable events={page.items} query={query} zone={clock.zone} change={change} />
          <nav aria-label="Pages" className="flex flex-wrap items-center justify-between gap-3">
            <label className="flex items-center gap-2">
              Per page
              <select
                className="field"
                value={query.size}
                onChange={(event) => change({ size: Number(event.target.value) as Query["size"] })}
              >
                {pageSizes.map((size) => (
                  <option key={size}>{size}</option>
                ))}
              </select>
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" className="chip" disabled={page.page === 1} onClick={() => turn(1)}>
                First
              </button>
              <button type="button" className="chip" disabled={page.page === 1} onClick={() => turn(page.page - 1)}>
                Previous
              </button>
              <span className="px-1">
                Page {page.page} of {page.pages}
              </span>
              <button type="button" className="chip" disabled={page.page === page.pages} onClick={() => turn(page.page + 1)}>
                Next
              </button>
              <button type="button" className="chip" disabled={page.page === page.pages} onClick={() => turn(page.pages)}>
                Last
              </button>
            </div>
          </nav>
        </>
      )}
    </div>
  );
}
