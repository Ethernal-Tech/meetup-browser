"use client";

import { useMemo, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { AskButton } from "@/components/chat/ask-button";
import { CloseIcon, PageButton } from "@/components/icons";
import { ChatPanel } from "@/components/chat/chat-panel";
import { useChat } from "@/components/chat/use-chat";
import { dayOf, idsOf, listOf, pageOf, removals, written, type Clock } from "@/lib/events/list";
import { clearedQuery, dateProblem, listChange, notStated, pageSizes, type Query } from "@/lib/events/query";
import type { MergedEvent } from "@/lib/events/types";
import { savedIds, toggleSaved, useSaved } from "@/lib/saved";
import { CalendarButton } from "./calendar-button";
import { OpenedEvent } from "./details-panel";
import { EventTable } from "./event-table";
import { eventsCount } from "./filter-groups";
import { Filters } from "./filters";
import { useEvents } from "./use-events";
import { useQuery } from "./use-query";

/**
 * The list with its filters. What it shows stands in the address. What is given to it, the heading
 * and the introduction, stands above the list, and it and the button of the chat are there in every
 * state of the list.
 */
export function EventBrowser({ children }: { children: ReactNode }) {
  const [query, change, close] = useQuery();
  const [upcoming, retryUpcoming] = useEvents("events", true);
  const picking = query.pick.length > 0;
  const viewing = picking || query.saved;
  const entries = useSaved();
  const saved = useMemo(() => new Set(savedIds(entries)), [entries]);
  /** What could not be done with a star. */
  const [note, setNote] = useState("");
  // A saved event that is not to come may be over, or gone.
  const savedMissing = useMemo(() => {
    if (upcoming.state !== "ready") return false;
    const here = new Set(upcoming.events.flatMap(idsOf));
    return entries.some((ids) => !ids.some((id) => here.has(id)));
  }, [upcoming, entries]);
  // A picked event that is not to come may be over.
  const missing = useMemo(() => {
    if (upcoming.state !== "ready" || query.pick.length === 0) return false;
    const here = new Set(upcoming.events.flatMap(idsOf));
    return query.pick.some((id) => !here.has(id));
  }, [upcoming, query.pick]);
  // A view takes the past only when it is needed, whatever the past switch says.
  const listsPast = query.saved ? savedMissing : picking ? missing : query.past;
  // The count of "My list" needs it too.
  const [past, retryPast] = useEvents("past", listsPast || savedMissing);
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
  const found = useMemo(
    () => (events && clock ? listOf(events, query, clock, saved) : null),
    [events, query, clock, saved],
  );
  // Every saved event that is in the data, once it can be known.
  const kept = useMemo(() => {
    if (entries.length === 0) return null;
    if (upcoming.state !== "ready" || (savedMissing && past.state !== "ready")) return undefined;
    const all = savedMissing && past.state === "ready" ? [...past.events, ...upcoming.events] : upcoming.events;
    return all.filter((event) => idsOf(event).some((id) => saved.has(id))).length;
  }, [entries, saved, upcoming, past, savedMissing]);
  const priced = useMemo(() => events?.some((event) => event.price !== "unknown") ?? false, [events]);
  // Said once, for as long as no source says any of the three.
  const bare = useMemo(
    () => !events?.some((event) => event.venue || event.startsAt.length > 10 || event.price !== "unknown"),
    [events],
  );
  // Counted only for a list with nothing in it.
  const ways = useMemo(
    () => (events && clock && found?.length === 0 ? removals(events, query, clock, saved) : []),
    [events, clock, found, query, saved],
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
  const askButton = useRef<HTMLButtonElement>(null);
  const frame = (list: ReactNode) => (
    <>
      {children}
      <AskButton chat={chat} ref={askButton} />
      {list}
      <ChatPanel
        chat={chat}
        events={loaded ?? []}
        zone={clock?.zone ?? "UTC"}
        ready={loaded !== null && clock !== null}
        button={askButton}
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
  const lacking = listsPast && past.state !== "ready";
  const waiting = lacking && (!viewing || found.length === 0);
  const page = pageOf(found, query);
  const turn = (number: number) => {
    change({ page: number });
    document.getElementById("events")?.scrollIntoView();
  };
  const hours = found.some((event) => event.startsAt.length > 10);
  const filtering = { events, query, clock, change, askAbout: chat.askAbout };
  const focusCount = () => count.current?.focus();
  // The days do not apply to picks.
  const problem = viewing ? null : dateProblem(query, clock.today);
  // Which list is shown is said with the count, for the others are not in sight.
  const which = query.saved ? "saved" : picking ? "picked" : query.past ? "past" : "upcoming";
  const star = (event: MergedEvent) => {
    // Entries that are in neither file make room, which only both files can tell.
    const known =
      !savedMissing || past.state === "ready"
        ? new Set([...upcoming.events, ...(past.state === "ready" ? past.events : [])].flatMap(idsOf))
        : undefined;
    const done = toggleSaved(event, known);
    // In "My list" the row goes with its star, so the focus moves on to the count.
    if (query.saved && done !== "full") focusCount();
    setNote(
      done === "full"
        ? "My list is full: it holds 200 events. Remove one to save another."
        : done === "unkept"
          ? "Your browser will not keep this change, so it holds only until you leave the page."
          : "",
    );
  };

  return frame(
    <div className="flex flex-col gap-4">
      <Filters
        filtering={filtering}
        priced={priced}
        found={waiting ? null : found.length}
        focusCount={focusCount}
        kept={kept}
      />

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
          {query.saved && !waiting && (
            <>
              <button
                type="button"
                className="chip chip-on"
                aria-label={`Remove My list (${found.length})`}
                title={`Remove My list (${found.length})`}
                onClick={() => {
                  focusCount();
                  change({ saved: false });
                }}
              >
                My list ({found.length})<span aria-hidden>✕</span>
              </button>
              {found.length > 0 && <CalendarButton events={found} label="Add all to calendar" />}
            </>
          )}
        </div>
        {query.saved && (
          <p className="text-sm text-muted">
            Kept in this browser. Other sites of the same owner can read it.
            {hours && ` Times are in your zone (${clock.zone}).`}
          </p>
        )}
        {!waiting && !query.saved && (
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
      <EventTable
        events={waiting ? [] : page.items}
        filtering={filtering}
        priced={priced}
        saved={saved}
        star={star}
      />

      {note && (
        <div
          role="alert"
          // Above the table, wherever the pressed star is.
          className="fixed bottom-4 left-4 z-15 flex max-w-[min(30rem,calc(100%-2rem))] items-center gap-2 rounded-(--round) border border-edge bg-surface p-3"
        >
          <p>{note}</p>
          <button type="button" className="chip chip-icon" aria-label="Close" title="Close" onClick={() => setNote("")}>
            <CloseIcon />
          </button>
        </div>
      )}

      {!waiting && page.total === 0 && (
        <div data-testid="no-result" className="flex flex-col items-start gap-3 border border-line p-6">
          <p className="[overflow-wrap:anywhere]">
            {query.saved
              ? "Nothing is saved here. Press the star of an event to keep it."
              : query.text && !viewing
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
            <PageButton name="First" disabled={page.page === 1} onClick={() => turn(1)} />
            <PageButton name="Previous" disabled={page.page === 1} onClick={() => turn(page.page - 1)} />
            <span className="px-1">
              Page {page.page} of {page.pages}
            </span>
            <PageButton name="Next" disabled={page.page === page.pages} onClick={() => turn(page.page + 1)} />
            <PageButton name="Last" disabled={page.page === page.pages} onClick={() => turn(page.pages)} />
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
