"use client";

// Everything the site knows about one event. The words come from others: they are only ever text.
import { useEffect, useId, useRef } from "react";
import { worthReading } from "@/lib/events/description";
import { detailOf, priceText } from "@/lib/events/details";
import { formatNames, kindNames, labelOf } from "@/lib/events/labels";
import { linkOf } from "@/lib/events/link";
import { idsOf, onNow, placeText, whenText, type Clock } from "@/lib/events/list";
import type { MergedEvent } from "@/lib/events/types";
import { CloseIcon } from "../icons";
import { Place, sourcesOf, topicsOf } from "./event-table";
import { useDetails, type Details } from "./use-details";

/**
 * The panel of the event that the address names, if the list has it. It stays in the page while no
 * panel is open, so that the details are read once and the focus finds its way back.
 */
export function OpenedEvent({
  events,
  id,
  clock,
  close,
  focusCount,
}: {
  events: MergedEvent[];
  id: string | null;
  clock: Clock;
  close: () => void;
  focusCount: () => void;
}) {
  // By the id of any of its sources: an older address may name the one that is no longer first.
  const event = id ? events.find((one) => idsOf(one).includes(id)) : undefined;
  const [details, retry] = useDetails(event?.details === true);

  const shown = event?.id;
  const before = useRef(shown);
  useEffect(() => {
    const closed = before.current;
    before.current = shown;
    if (!closed || shown) return;
    // To the button that opened it, or to the count when its row is not listed.
    const button = document.querySelector<HTMLElement>(`[data-details="${closed}"]`);
    if (button) button.focus();
    else focusCount();
  }, [shown, focusCount]);

  return event && <Panel key={event.id} event={event} clock={clock} details={details} retry={retry} close={close} />;
}

const fromPage = <span className="block text-sm text-muted">From the organizer&apos;s page</span>;

function Panel({
  event,
  clock,
  details,
  retry,
  close,
}: {
  event: MergedEvent;
  clock: Clock;
  details: Details;
  retry: () => void;
  close: () => void;
}) {
  const title = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (dialog.current!.open) return;
    dialog.current!.showModal();
    // The browser would choose a title that scrolls, for it comes first.
    closeButton.current!.focus();
  }, []);

  const detail = event.details && details.state === "ready" ? detailOf(details.events, event.id) : {};
  const own = worthReading(event.description, event.title);
  const description = own ?? worthReading(detail.description, event.title);
  const price = priceText(event, detail);
  const url = linkOf(event.url);
  const rows: [string, React.ReactNode][] = [
    [
      "When",
      <>
        {whenText(event, clock.zone)}
        {onNow(event, clock) && <span className="block font-semibold">On now</span>}
        {event.startsAt.length > 10 && <span className="block text-sm text-muted">Your time ({clock.zone})</span>}
      </>,
    ],
    ["Place", (event.venue || placeText(event)) && <Place event={event} withVenue />],
    ["Format", event.format !== "unknown" && formatNames[event.format]],
    ["Type", kindNames[event.kind]],
    ["Topics", topicsOf(event)],
    ["Language", event.language && labelOf("language", event.language)],
    ["Organizer", event.organizer],
    [
      "Price",
      price && (
        <>
          {price}
          {event.price === "unknown" && fromPage}
        </>
      ),
    ],
    [event.alsoIn.length > 0 ? "Sources" : "Source", sourcesOf(event)],
  ];

  return (
    <dialog
      ref={dialog}
      className="panel"
      aria-labelledby={title}
      // Esc and the button close it, and then the address follows. It can be open again by then.
      onClose={(closed) => {
        if (!closed.currentTarget.open) close();
      }}
    >
      {/* Stays in sight, so that there is always a way out. */}
      <div className="sticky top-0 flex items-start justify-between gap-3 border-b border-line bg-surface px-4 py-3 sm:px-6">
        {/* A long title scrolls, so that it does not cover a small screen. */}
        <h2 id={title} className="max-h-[30dvh] min-w-0 self-center overflow-y-auto text-xl [overflow-wrap:anywhere]">
          {event.title}
        </h2>
        <button
          ref={closeButton}
          type="button"
          className="chip chip-icon shrink-0"
          aria-label="Close"
          title="Close"
          onClick={() => dialog.current!.close()}
        >
          <CloseIcon />
        </button>
      </div>

      <div className="flex flex-col items-start gap-5 px-4 py-4 [overflow-wrap:anywhere] sm:px-6">
        {description && (
          <p className="whitespace-pre-line">
            {description}
            {!own && fromPage}
          </p>
        )}
        {event.details && details.state === "loading" && (
          <p role="status" className="text-muted">
            Loading more from the organizer&apos;s page…
          </p>
        )}
        {event.details && details.state === "failed" && (
          <div role="alert" className="flex flex-wrap items-center gap-3">
            <p>What the organizer&apos;s page says could not be loaded.</p>
            <button
              type="button"
              className="btn"
              onClick={() => {
                // This button goes while the file comes.
                closeButton.current!.focus();
                retry();
              }}
            >
              Try again
            </button>
          </div>
        )}

        <dl className="grid w-full grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2">
          {rows.map(
            ([name, value]) =>
              value && (
                <div key={name} className="contents">
                  <dt className="text-muted">{name}</dt>
                  <dd>{value}</dd>
                </div>
              ),
          )}
        </dl>

        {url && (
          <a href={url} target="_blank" rel="noopener noreferrer" className="btn btn-primary">
            Open the organizer&apos;s page<span aria-hidden>↗</span>
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        )}
      </div>
    </dialog>
  );
}
