import { createHash } from "node:crypto";
import { topics, type TopicId } from "./topics";
import {
  eventFormats,
  eventKinds,
  eventPrices,
  type EventDraft,
  type ListedEvent,
} from "./types";

export type NewEvent = { ok: true; event: ListedEvent } | { ok: false; problems: string[] };

const longestDescription = 300;

/**
 * The one way in which an event comes into the app. Every reader passes what it found through here.
 * A value that is wrong is a problem and never becomes "unknown", so that the reader gets mended.
 * It runs only when the events are read, never in the browser.
 */
export function newEvent(draft: EventDraft): NewEvent {
  const problems: string[] = [];

  /** The value, or `null` with a problem when `read` throws. */
  const check = <T>(field: keyof EventDraft, read: (value: unknown) => T): T | null => {
    try {
      return read(draft[field]);
    } catch (error) {
      problems.push(`${field}: ${(error as Error).message}`);
      return null;
    }
  };

  const key = check("key", needed);
  const sourceId = check("sourceId", readSourceId);
  const startsAt = check("startsAt", (value) => readTime(needed(value)));
  const event = {
    id: `${sourceId}-${createHash("sha256").update(String(key)).digest("hex").slice(0, 12)}`,
    kind: check("kind", oneOf(eventKinds)),
    title: check("title", needed),
    description: check("description", (value) => shorten(text(value))),
    startsAt,
    endsAt: check("endsAt", (value) => readEnd(text(value), startsAt)),
    timezone: check("timezone", (value) => readTimezone(text(value))),
    format: check("format", (value) => oneOf(eventFormats)(value ?? "unknown")),
    city: check("city", text),
    country: check("country", (value) => readCountry(text(value))),
    venue: check("venue", text),
    topics: check("topics", readTopics),
    language: check("language", (value) => readLanguage(text(value))),
    organizer: check("organizer", text),
    provider: check("provider", text),
    price: check("price", (value) => oneOf(eventPrices)(value ?? "unknown")),
    url: check("url", (value) => readAddress(needed(value))),
    sourceId,
  };
  // Without a problem, only the fields that may be null are null.
  return problems.length > 0 ? { ok: false, problems } : { ok: true, event: event as ListedEvent };
}

function text(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") throw new Error("is not text");
  return value.replace(/\s+/g, " ").trim() || null;
}

function needed(value: unknown): string {
  const found = text(value);
  if (found === null) throw new Error("is missing");
  return found;
}

const oneOf =
  <T extends string>(allowed: readonly T[]) =>
  (value: unknown): T => {
    const found = allowed.find((one) => one === value);
    if (found === undefined) throw new Error(`"${value}" is not one of ${allowed.join(", ")}`);
    return found;
  };

function readSourceId(value: unknown): string {
  const id = needed(value);
  if (!/^[a-z0-9-]+$/.test(id)) throw new Error(`"${id}" may only have a-z, 0-9 and -`);
  return id;
}

function shorten(value: string | null): string | null {
  if (value === null || value.length <= longestDescription) return value;
  // One character less, for the "…". Half of an emoji must not stay behind.
  const start = value.slice(0, longestDescription - 1).replace(/[\uD800-\uDBFF]$/, "");
  const space = start.lastIndexOf(" ");
  return `${space > 0 ? start.slice(0, space) : start}…`;
}

const isDay = (value: string) => value.length === 10;

function readTime(value: string): string {
  const [, day, hour] =
    /^(\d{4}-\d{2}-\d{2})(T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2}))?$/.exec(value) ?? [];
  if (!day) throw new Error(`"${value}" is neither a day nor an hour with its time zone`);
  // JavaScript turns 30 February into 2 March.
  const date = new Date(`${day}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== day) {
    throw new Error(`there is no day ${day}`);
  }
  if (!hour) return day;
  const moment = new Date(value);
  if (Number.isNaN(moment.getTime())) throw new Error(`there is no hour ${value}`);
  return moment.toISOString().replace(/\.\d+Z$/, "Z");
}

function readEnd(value: string | null, startsAt: string | null): string | null {
  if (value === null) return null;
  const end = readTime(value);
  // A wrong start is a problem of its own.
  if (startsAt === null) return end;
  if (isDay(end) !== isDay(startsAt)) throw new Error("only one of the start and the end has an hour");
  if (end < startsAt) throw new Error(`${end} is before the start, ${startsAt}`);
  return end;
}

function readTimezone(value: string | null): string | null {
  if (value === null) return null;
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
  } catch {
    throw new Error(`there is no time zone "${value}"`);
  }
  return value;
}

const countryNames = new Intl.DisplayNames("en", { type: "region", fallback: "none" });
const languageNames = new Intl.DisplayNames("en", { type: "language", fallback: "none" });

function readCountry(value: string | null): string | null {
  if (value === null) return null;
  if (!/^[a-z]{2}$/i.test(value) || !countryNames.of(value.toUpperCase())) {
    throw new Error(`"${value}" is not the code of a country`);
  }
  // Also turns UK into GB.
  return new Intl.Locale(`und-${value}`).region ?? null;
}

function readLanguage(value: string | null): string | null {
  if (value === null) return null;
  const code = value.toLowerCase();
  if (!/^[a-z]{2}$/.test(code) || !languageNames.of(code)) {
    throw new Error(`"${value}" is not the code of a language`);
  }
  return code;
}

function readTopics(value: unknown): TopicId[] | null {
  if (value === undefined || value === null) return null;
  if (!Array.isArray(value)) throw new Error("is not a list");
  return [...new Set(value.map(oneOf(Object.keys(topics) as TopicId[])))];
}

function readAddress(value: string): string {
  if (!URL.canParse(value) || !/^https?:$/.test(new URL(value).protocol)) {
    throw new Error(`"${value}" is not an address of a page`);
  }
  return value;
}
