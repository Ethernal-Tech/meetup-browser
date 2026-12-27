"use client";

import { useMemo, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { AskField } from "@/components/chat/ask-field";
import { ChatPanel } from "@/components/chat/chat-panel";
import { useChat } from "@/components/chat/use-chat";
import { dayOf, idsOf, listOf, pageOf, removals, written, type Clock } from "@/lib/events/list";
import { clearedQuery, dateProblem, listChange, notStated, pageSizes, type Query } from "@/lib/events/query";
import { OpenedEvent } from "./details-panel";
import { EventTable } from "./event-table";
import { eventsCount } from "./filter-groups";
import { Filters } from "./filters";
import { useEvents } from "./use-events";
import { useQuery } from "./use-query";

/**
 * The list with its filters. What it shows stands in the address. The heading, what stands under it
 * and the chat are there in every state of the list.
 */
export function EventBrowser({ heading, children }: { heading: ReactNode; children: ReactNode }) {
  const [query, change, close] = useQuery();
  const [upcoming, retryUpcoming] = useEvents("events", true);
  const viewing = query.pick.length > 0;
  // A picked event that is not to come may be over.
  const missing = useMemo(() => {
    if (upcoming.state !== "ready" || query.pick.length === 0) return false;
    const here = new Set(upcoming.events.flatMap(idsOf));
    return query.pick.some((id) => !here.has(id));
  }, [upcoming, query.pick]);
  // Picks take the past only when it is needed, whatever the past switch says.
  const wantsPast = viewing ? missing : query.past;
  const [past, retryPast] = useEvents("past", wantsPast);
  // Only in the browser is the visitor's zone known, and the page was built on another day.
  const [clock] = useState<Clock | null>(() => {
    if (typeof window === "undefined") return null;
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return { zone, today: dayOf(new Date(), zone) };
  });

  // An event can be over for the visitor before the next refresh moves it.
  const events = useMemo(() => {
    if (upcoming.state !== "ready") return null;
    return (query.past || viewing) && past.state === "ready" ? [...past.events, ...upcoming.events] : upcoming.events;
  }, [upcoming, past, query.past, viewing]);
  const found = useMemo(() => (events && clock ? listOf(events, query, clock) : null), [events, query, clock]);
  const priced = useMemo(() => events?.some((event) => event.price !== "unknown") ?? false, [events]);
  // Said once, for as long as no source says any of the three.
  const bare = useMemo(
    () => !events?.some((event) => event.venue || event.startsAt.length > 10 || event.price !== "unknown"),
    [events],
  );
  // Counted only for a list with nothing in it.
  const ways = useMemo(
    () => (events && clock && found?.length === 0 ? removals(events, query, clock) : []),
    [events, clock, found, query],
  );
  const count = useRef<HTMLParagraphElement>(null);

  // A choice of topics leaves out the events that have none yet, which the visitor cannot know.
  const topics = query.selected.topic;
  const unsorted = useMemo(() => {
    if (!events || !clock || viewing || !topics?.length || topics.includes(notStated)) return 0;
    return listOf(events, { ...query, selected: { ...query.selected, topic: [notStated] } }, clock).length;
  }, [events, query, clock, viewing, topics]);

  const loaded = upcoming.state === "ready" ? upcoming.events : null;
  const chat = useChat({ events: loaded, clock, query, change });
  const field = useRef<HTMLInputElement>(null);
  const frame = (list: ReactNode) => (
    <>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        {heading}
        <AskField chat={chat} disabled={!loaded || !clock} ref={field} />
      </div>
      {children}
      {list}
      <ChatPanel
        chat={chat}
        events={loaded ?? []}
        zone={clock?.zone ?? "UTC"}
        field={field}
        showList={() => count.current?.focus()}
      />
    </>
  );

  if (upcoming.state === "failed") return frame(<Failed retry={retryUpcoming} />);
  if (!events || !found || !clock || upcoming.state !== "ready") {
    return frame(<p role="status">Loading events…</p>);
  }

  // The filters stay where they are while the past events come, and when they do not. Picks that are
  // found are listed at once; the others can still come.
  const lacking = wantsPast && past.state !== "ready";
  const waiting = lacking && (!viewing || found.length === 0);
  const page = pageOf(found, query);
  const turn = (number: number) => {
    change({ page: number });
    document.getElementById("events")?.scrollIntoView();
  };
  const hours = found.some((event) => event.startsAt.length > 10);
  const filtering = { events, query, clock, change };
  const focusCount = () => count.current?.focus();
  // The days do not apply to picks.
  const problem = viewing ? null : dateProblem(query, clock.today);
  // Which list is shown is said with the count, for the others are not in sight.
  const which = viewing ? "picked" : query.past ? "past" : "upcoming";

  return frame(
    <div className="flex flex-col gap-4">
      <Filters filtering={filtering} priced={priced} found={waiting ? null : found.length} focusCount={focusCount} />

      <div id="events" className="flex flex-wrap items-center justify-between gap-2 scroll-mt-4">
        {/* As high without the button as with it, so that nothing below moves when it comes back. */}
        <div className="flex min-h-10 flex-wrap items-center gap-x-4">
          {/* Always here, so that the focus has where to go. */}
          <p ref={count} role="status" tabIndex={-1} className="font-semibold">
            {waiting
              ? past.state !== "failed" && "Loading events…"
              : page.total === 0
                ? `No ${which} events`
                : `${page.from}–${page.to} of ${page.total} ${which} ${page.total === 1 ? "event" : "events"}`}
          </p>
          {/* A range that ended offers the past below, with its reason. */}
          {!waiting && !viewing && problem !== "past-dates" && (
            <button
              type="button"
              className="min-h-10 cursor-pointer text-link underline"
              onClick={() => {
                focusCount();
                change(listChange(!query.past));
              }}
            >
              {query.past ? "Show upcoming events" : "Show past events"}
            </button>
          )}
        </div>
        {!waiting && (
          <p className="text-sm text-muted">
            {bare && page.total > 0 && <span>Venue, start time and price are on each event&apos;s page. </span>}
            {hours && `Times are in your zone (${clock.zone}). `}Updated{" "}
            {written(dayOf(new Date(upcoming.readAt), clock.zone))}.
          </p>
        )}
      </div>

      {lacking && past.state === "failed" && (
        <Failed retry={retryPast}>
          {!viewing && (
            <button
              type="button"
              className="btn"
              onClick={() => {
                focusCount();
                change(listChange(false));
              }}
            >
              Show upcoming events
            </button>
          )}
        </Failed>
      )}

      {problem === "to-before-from" && <p>&quot;To&quot; is before &quot;From&quot;.</p>}
      {problem === "past-dates" && (
        <div className="flex flex-wrap items-center gap-3">
          <p>These days are over. Past events are a separate list.</p>
          <button
            type="button"
            className="btn"
            onClick={() => {
              focusCount();
              change(listChange(true));
            }}
          >
            Show past events
          </button>
        </div>
      )}

      {!waiting && unsorted > 0 && (
        <p className="flex flex-wrap items-center gap-3 border border-line px-3 py-2">
          {unsorted === 1 ? "1 event" : `${unsorted} events`} with no topic yet {unsorted === 1 ? "is" : "are"} hidden.
          <button
            type="button"
            className="chip"
            onClick={() => {
              focusCount();
              change({ selected: { ...query.selected, topic: [...topics!, notStated] } });
            }}
          >
            Include {unsorted === 1 ? "it" : "them"}
          </button>
        </p>
      )}

      {/* The headers stay with nothing under them, so that their filters can be taken off. */}
      <EventTable events={waiting ? [] : page.items} filtering={filtering} priced={priced} />

      {!waiting && page.total === 0 && (
        <div data-testid="no-result" className="flex flex-col items-start gap-3 border border-line p-6">
          <p className="[overflow-wrap:anywhere]">
            {query.text && !viewing
              ? `Nothing matches “${query.text}” with these filters.`
              : "Nothing matches these filters."}
          </p>
          <div className="flex max-w-full flex-wrap gap-2">
            {ways.map(({ of, value, label, next, count: gives }) => (
              <button
                key={`${of} ${value}`}
                type="button"
                className="chip max-w-full"
                onClick={() => {
                  focusCount();
                  change(next);
                }}
              >
                <span className="min-w-0 text-left [overflow-wrap:anywhere]">
                  Remove {label} ({eventsCount(gives)})
                </span>
              </button>
            ))}
          </div>
          {(ways.length > 0 || query.past) && (
            <button
              type="button"
              className="min-h-10 cursor-pointer text-link underline"
              onClick={() => {
                flushSync(() => change(clearedQuery(query)));
                focusCount();
              }}
            >
              Clear all filters
            </button>
          )}
        </div>
      )}

      {!waiting && page.total > 0 && (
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
      )}

      <OpenedEvent events={events} id={query.open} clock={clock} close={close} focusCount={focusCount} />
    </div>,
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
