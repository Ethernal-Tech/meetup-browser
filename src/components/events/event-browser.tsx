"use client";

import { useMemo, useState } from "react";
import { dayOf, listOf, pageOf, written, type Clock } from "@/lib/events/list";
import { notStated, pageSizes, type Query } from "@/lib/events/query";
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
    return query.past && past.state === "ready" ? [...past.events, ...upcoming.events] : upcoming.events;
  }, [upcoming, past, query.past]);
  const found = useMemo(() => (events && clock ? listOf(events, query, clock) : null), [events, query, clock]);
  const priced = useMemo(() => events?.some((event) => event.price !== "unknown") ?? false, [events]);

  // A choice of topics leaves out the events that have none yet, which the visitor cannot know.
  const topics = query.selected.topic;
  const unsorted = useMemo(() => {
    if (!events || !clock || !topics?.length || topics.includes(notStated)) return 0;
    return listOf(events, { ...query, selected: { ...query.selected, topic: [notStated] } }, clock).length;
  }, [events, query, clock, topics]);

  if (upcoming.state === "failed") return <Failed retry={retryUpcoming} />;
  if (!events || !found || !clock || upcoming.state !== "ready") return <p role="status">Loading events…</p>;

  // The filters stay where they are while the past events come, and when they do not.
  const waiting = query.past && past.state !== "ready";
  const page = pageOf(found, query);
  const turn = (number: number) => {
    change({ page: number });
    document.getElementById("events")?.scrollIntoView();
  };
  const hours = found.some((event) => event.startsAt.length > 10);

  return (
    <div className="flex flex-col gap-4">
      <Filters events={events} query={query} clock={clock} change={change} />

      {waiting ? (
        past.state === "failed" ? (
          <Failed retry={retryPast}>
            <button type="button" className="btn" onClick={() => change({ past: false, sort: "date", descending: false })}>
              Show upcoming events
            </button>
          </Failed>
        ) : (
          <p role="status">Loading events…</p>
        )
      ) : (
        <>
          <div id="events" className="flex flex-wrap items-center justify-between gap-2 scroll-mt-4">
            <p role="status" className="font-semibold">
              {page.total === 0 ? "No events" : `${page.from}–${page.to} of ${page.total} events`}
            </p>
            <p className="text-sm text-muted">
              {hours && `Times are in your zone (${clock.zone}). `}Updated{" "}
              {written(dayOf(new Date(upcoming.readAt), clock.zone))}.
            </p>
          </div>

          {unsorted > 0 && (
            <p className="flex flex-wrap items-center gap-3 border border-line px-3 py-2">
              {unsorted === 1 ? "1 event" : `${unsorted} events`} not sorted by topic yet{" "}
              {unsorted === 1 ? "is" : "are"} hidden.
              <button
                type="button"
                className="chip"
                onClick={() => change({ selected: { ...query.selected, topic: [...topics!, notStated] } })}
              >
                Include {unsorted === 1 ? "it" : "them"}
              </button>
            </p>
          )}

          {page.total === 0 ? (
            <div className="flex flex-wrap items-center gap-4 border border-line p-6">
              {query.text ? (
                <>
                  <p className="[overflow-wrap:anywhere]">Nothing matches “{query.text}” with these filters.</p>
                  <button type="button" className="btn" onClick={() => change({ text: "" })}>
                    Clear search
                  </button>
                </>
              ) : (
                <p>Nothing matches these filters.</p>
              )}
            </div>
          ) : (
            <>
              <EventTable events={page.items} query={query} clock={clock} priced={priced} change={change} />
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
        </>
      )}
    </div>
  );
}

function Failed({ retry, children }: { retry: () => void; children?: React.ReactNode }) {
  return (
    <div role="alert" className="flex flex-wrap items-center gap-4">
      <p>The events could not be loaded.</p>
      <button type="button" className="btn" onClick={retry}>
        Try again
      </button>
      {children}
    </div>
  );
}
