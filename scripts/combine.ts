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

/** Throws when nothing is left to show, so that the last files stay. */
export function combine(
  before: Partial<Kept>,
  readings: Record<SourceId, Reading | Error>,
  now: Date,
): Combined {
  const today = now.toISOString().slice(0, 10);
  // The same day a year ago.
  const oldest = `${now.getUTCFullYear() - 1}${today.slice(4)}`;
  const toCome = (event: ListedEvent) => lastDay(event) >= today;
  const notes: string[] = [];

  const kept = {} as Kept;
  for (const id of sourceIds) {
    const old = before[id] ?? [];
    const reading = readings[id];
    const had = old.filter(toCome).length;
    let doubt: string | null = null;
    if (reading instanceof Error) doubt = quoted(reading.message);
    else {
      const lists = reading.events.filter(toCome).length;
      // A source that has changed its form often gives only a part.
      if (lists < had / 2) doubt = `it lists ${lists} to come, before it had ${had}`;
    }

    let events = old;
    if (doubt === null) {
      const listed = (reading as Reading).events;
      // A source drops what is over, or lists it again under another id.
      const known = new Set(listed.flatMap((event) => [event.id, sameAs(event)]));
      const over = old.filter(
        (event) => !toCome(event) && !known.has(event.id) && !known.has(sameAs(event)),
      );
      events = [...listed, ...over];
    } else {
      notes.push(`${id}: kept the old events: ${doubt}`);
    }
    kept[id] = events.filter((event) => lastDay(event) >= oldest);
  }

  const all = merge(sourceIds.flatMap((id) => kept[id])).sort(
    (a, b) => compare(a.startsAt, b.startsAt) || compare(a.id, b.id),
  );
  const upcoming = all.filter(toCome);
  if (upcoming.length === 0) throw new Error("There is no event to come");
  return { kept, upcoming, past: all.filter((event) => !toCome(event)), notes };
}

const sameAs = (event: ListedEvent) => `${event.url} ${firstDay(event)} ${event.title}`;
const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
