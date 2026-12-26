import type { sources } from "../sources/catalog";
import type { TopicId } from "./topics";

export const eventKinds = ["meetup", "conference"] as const;
export const eventFormats = ["online", "in-person", "hybrid", "unknown"] as const;
export const eventPrices = ["free", "paid", "unknown"] as const;

export type EventKind = (typeof eventKinds)[number];
export type EventFormat = (typeof eventFormats)[number];
export type EventPrice = (typeof eventPrices)[number];

/** A meetup or a conference as the app stores it. `null` means that the source does not say. */
export interface ListedEvent {
  /** `${sourceId}-${12 characters}`, the same on every day that the source is read */
  id: string;
  kind: EventKind;
  title: string;
  /** A short excerpt, plain text. A reader whose source has HTML turns it into text first. */
  description: string | null;
  /**
   * YYYY-MM-DD when only the day is known, else YYYY-MM-DDTHH:MM:SS with the offset of the source, so
   * that the day at the place is not lost. Compare hours with Date.parse, not as text.
   */
  startsAt: string;
  /** In the form of `startsAt`. A day is the last day of the event, not the one after it. */
  endsAt: string | null;
  /** Of the place where it is held, such as Europe/Belgrade, or UTC */
  timezone: string | null;
  format: EventFormat;
  city: string | null;
  /** ISO 3166-1, two capital letters */
  country: string | null;
  venue: string | null;
  /** `null` until it is sorted, empty when it belongs to none of them */
  topics: TopicId[] | null;
  /** ISO 639-1, two small letters */
  language: string | null;
  /** Who holds it */
  organizer: string | null;
  /** Where one registers, such as Luma. `null` when that is the event's own site. */
  provider: string | null;
  price: EventPrice;
  /** Its page, always http or https */
  url: string;
  /** Where we read it */
  sourceId: string;
}

/** What the organizer's page says about an event. It comes from others: never render it as HTML. */
export interface Detail {
  /** Plain text */
  description?: string;
  /** Only what the page states as data */
  price?: { kind: "free" | "paid"; amount?: number; currency?: string };
}

/** An event as it is published, once for all the sources that list it. */
export interface MergedEvent extends ListedEvent {
  /** The other sources that list it. Their licences ask to be named too. */
  alsoIn: string[];
  /** The ids of their listings, so that the event is found by each of them */
  alsoIds?: string[];
  /** Set when `details.json` has an entry for the event */
  details?: true;
}

/** A file of events that the page loads. */
export interface EventList {
  /** When the sources were last read */
  readAt: string;
  /** Whom to credit, and under which licence */
  sources: typeof sources;
  events: MergedEvent[];
}

type AlwaysKnown = "kind" | "title" | "startsAt" | "url" | "sourceId";

/** What a reader found. What it leaves out is unknown. */
export type EventDraft = Pick<ListedEvent, AlwaysKnown> &
  Partial<Omit<ListedEvent, AlwaysKnown | "id">> & {
    /** What the source calls this event. It must stay when the date or the title changes. */
    key: string;
  };
