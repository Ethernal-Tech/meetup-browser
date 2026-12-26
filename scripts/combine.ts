// Decides what a refresh may change. What could not be read stays as it was.
import { quoted } from "../src/lib/events/new-event";
import { firstDay, lastDay, merge } from "../src/lib/events/merge";
import type { ListedEvent, MergedEvent } from "../src/lib/events/types";
import { sourceIds, type SourceId } from "../src/lib/sources/catalog";
import type { Reading } from "../src/lib/sources/gather";

/** What is remembered of each source, before events of several are made one. */
export type Kept = Record<SourceId, ListedEvent[]>;

export interface Combined {
  kept: Kept;
  upcoming: MergedEvent[];
  past: MergedEvent[];
  /** For the log. */
  notes: string[];
}

/** The latest time on Earth: a day is over only when it is over there too. */
const lastZone = 12 * 3_600_000;

/**
 * An event that lasts longer goes as soon as its source drops it. Else spam that ends in 2099 would
 * stay, although its source took it down.
 */
const longestDays = 31;

/** Throws when no source can be read or nothing is left to show, so that the last files stay. */
export function combine(
  before: Partial<Kept>,
  readings: Record<SourceId, Reading | Error>,
  now: Date,
): Combined {
  const today = new Date(now.getTime() - lastZone).toISOString().slice(0, 10);
  // The same day a year ago.
  const oldest = `${Number(today.slice(0, 4)) - 1}${today.slice(4)}`;
  const toCome = (event: ListedEvent) => lastDay(event) >= today;
  // Unlike the end, the start is near when the day begins in UTC.
  const notStarted = (event: ListedEvent) => firstDay(event) > now.toISOString().slice(0, 10);
  const short = (event: ListedEvent) =>
    Date.parse(lastDay(event)) - Date.parse(firstDay(event)) <= longestDays * 86_400_000;
  const notes: string[] = [];

  const kept = {} as Kept;
  for (const id of sourceIds) {
    const old = before[id] ?? [];
    const reading = readings[id];
    let listed: ListedEvent[] | null = null;
    if (reading instanceof Error) {
      notes.push(`${id}: kept the old events: ${quoted(reading.message)}`);
    } else if (id === "local") {
      // We write this file ourselves: what is not in it, we took out.
      listed = reading.events;
    } else {
      const had = old.filter(notStarted).length;
      const lists = reading.events.filter(notStarted).length;
      // A source that has changed its form often gives only a part.
      if (!reading.partial && lists < had / 2) {
        notes.push(`${id}: kept the old events: it lists ${lists} to come, before it had ${had}`);
      } else listed = reading.events;
    }

    let events = old;
    if (id === "local") events = listed ?? old;
    else if (listed) {
      const partial = (reading as Reading).partial;
      if (partial) notes.push(`${id}: read only in part, so nothing was dropped`);
      // A source drops what has started, or lists it again under another id. What it drops before
      // the start was cancelled.
      const known = new Set(listed.flatMap((event) => [event.id, sameAs(event)]));
      const stay = old.filter(
        (event) =>
          (partial || (!notStarted(event) && short(event))) &&
          !known.has(event.id) &&
          !known.has(sameAs(event)),
      );
      events = [...listed, ...stay];
    }
    kept[id] = events.filter((event) => lastDay(event) >= oldest);
  }
  // Our own list is read from the repository, so it says nothing about the others.
  if (sourceIds.every((id) => id === "local" || readings[id] instanceof Error)) {
    throw new Error(["No source could be read", ...notes].join("\n"));
  }

  const all = merge(sourceIds.flatMap((id) => kept[id])).sort(
    (a, b) =>
      compare(firstDay(a), firstDay(b)) ||
      Date.parse(a.startsAt) - Date.parse(b.startsAt) ||
      compare(a.id, b.id),
  );
  const upcoming = all.filter(toCome);
  if (upcoming.length === 0) throw new Error(["There is no event to come", ...notes].join("\n"));
  return { kept, upcoming, past: all.filter((event) => !toCome(event)), notes };
}

const sameAs = (event: ListedEvent) => `${event.url} ${firstDay(event)} ${event.title}`;
const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
