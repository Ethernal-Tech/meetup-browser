import { createHash } from "node:crypto";
import { countries } from "./countries";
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
const longestName = 200;
const longestAddress = 2048;
/** Longer text than this is a mistake or an attack, and slow to clean. */
const longestInput = 100_000;

/**
 * The one way in which an event comes into the app. Every reader passes what it found through here.
 * A value that is wrong is a problem and never becomes "unknown", so that the reader gets mended.
 * It runs only when the events are read, never in the browser.
 */
export function newEvent(draft: EventDraft): NewEvent {
  if (typeof draft !== "object" || draft === null || Array.isArray(draft)) {
    return { ok: false, problems: ["is not an event"] };
  }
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
    title: check("title", (value) => shorten(needed(value), longestName)),
    description: check("description", excerpt),
    startsAt,
    endsAt: check("endsAt", (value) => readEnd(text(value), startsAt)),
    timezone: check("timezone", (value) => readTimezone(text(value))),
    format: check("format", (value) => oneOf(eventFormats)(value ?? "unknown")),
    city: check("city", name),
    country: check("country", (value) => readCountry(text(value))),
    venue: check("venue", name),
    topics: check("topics", readTopics),
    language: check("language", (value) => readLanguage(text(value))),
    organizer: check("organizer", name),
    provider: check("provider", name),
    price: check("price", (value) => oneOf(eventPrices)(value ?? "unknown")),
    url: check("url", (value) => readAddress(needed(value))),
    sourceId,
  };
  // Such as a typing mistake in a list that is written by hand.
  const unknown = Object.keys(draft).filter(
    (field) => field !== "key" && (field === "id" || !Object.hasOwn(event, field)),
  );
  problems.push(...unknown.slice(0, 3).map((field) => `unknown field ${quoted(field)}`));
  if (unknown.length > 3) problems.push(`${unknown.length - 3} more unknown fields`);
  // Without a problem, only the fields that may be null are null.
  return problems.length > 0 ? { ok: false, problems } : { ok: true, event: event as ListedEvent };
}

/** A description as it is kept: plain, visible and short, or `null`. Throws on what is no text. */
export function excerpt(value: unknown): string | null {
  return shorten(text(value), longestDescription);
}

function text(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") throw new Error("is not text");
  if (value.length > longestInput) throw new Error(`has more than ${longestInput} characters`);
  return visible(value) || null;
}

/**
 * Without what one cannot see, which could carry text that only the chatbot reads. Two characters
 * that join letters and emoji stay, and one that gives emoji their colour, but no row of them.
 */
function visible(value: string): string {
  const seen = value
    .replace(/(?![\s\u200c\u200d\ufe0f])[\p{C}\p{Default_Ignorable_Code_Point}\u2800]/gu, "")
    .replace(/(?<=[\u200c\u200d])[\u200c\u200d\ufe0f]+|(?<=\ufe0f)\ufe0f+/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return /[\p{L}\p{N}\p{P}\p{S}]/u.test(seen) ? seen : "";
}

/**
 * A value of a source for a message. The log of a GitHub Action takes a line that starts with "::",
 * or has "##[", for a command.
 */
export function quoted(value: unknown): string {
  if (typeof value !== "string") return `a value of type ${typeof value}`;
  return JSON.stringify(shorten(visible(value.slice(0, 500)), 80)).replaceAll("##[", "## [");
}

const name = (value: unknown) => shorten(text(value), longestName);

function needed(value: unknown): string {
  const found = text(value);
  if (found === null) throw new Error("is missing");
  return found;
}

const oneOf =
  <T extends string>(allowed: readonly T[]) =>
  (value: unknown): T => {
    const found = allowed.find((one) => one === value);
    if (found === undefined) throw new Error(`${quoted(value)} is not one of ${allowed.join(", ")}`);
    return found;
  };

function readSourceId(value: unknown): string {
  const id = needed(value);
  if (!/^[a-z0-9-]+$/.test(id)) throw new Error(`${quoted(id)} may only have a-z, 0-9 and -`);
  return id;
}

function shorten(value: string | null, longest: number): string | null {
  if (value === null || value.length <= longest) return value;
  // One character less, for the "…". Half of an emoji must not stay behind.
  const start = value.slice(0, longest - 1).replace(/[\uD800-\uDBFF]$/, "");
  const space = start.lastIndexOf(" ");
  return `${space > 0 ? start.slice(0, space) : start}…`;
}

const isDay = (value: string) => value.length === 10;

function readTime(value: string): string {
  const [, day, hour, seconds = ":00", offset] =
    /^(\d{4}-\d{2}-\d{2})(?:T(\d{2}:\d{2})(:\d{2})?(?:\.\d+)?(Z|[+-]\d{2}:\d{2}))?$/.exec(value) ?? [];
  if (!day) throw new Error(`${quoted(value)} is neither a day nor an hour with its time zone`);
  // JavaScript turns 30 February into 2 March.
  const date = new Date(`${day}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== day) {
    throw new Error(`there is no day ${day}`);
  }
  if (day < "2000" || day >= "2100") throw new Error(`the year of ${day} must be a mistake`);
  if (!hour) return day;
  const time = `${day}T${hour}${seconds}${offset}`;
  // JavaScript takes 24:00 for the next day.
  if (hour >= "24" || Number.isNaN(Date.parse(time))) throw new Error(`there is no hour ${quoted(value)}`);
  return time;
}

function readEnd(value: string | null, startsAt: string | null): string | null {
  if (value === null) return null;
  const end = readTime(value);
  // A wrong start is a problem of its own.
  if (startsAt === null) return end;
  if (isDay(end) !== isDay(startsAt)) throw new Error("only one of the start and the end has an hour");
  if (Date.parse(end) < Date.parse(startsAt)) throw new Error(`${end} is before the start, ${startsAt}`);
  return end;
}

function readTimezone(value: string | null): string | null {
  if (value === null) return null;
  if (value === "UTC" || value === "Etc/UTC") return "UTC";
  // An offset or a name such as CET is not a place.
  if (!/^[A-Z][A-Za-z]+(\/[A-Z][A-Za-z_-]*)+$/.test(value)) {
    throw new Error(`${quoted(value)} is not a time zone such as Europe/Belgrade`);
  }
  try {
    const known = new Intl.DateTimeFormat("en", { timeZone: value }).resolvedOptions().timeZone;
    // Mends the capital letters, but does not turn Europe/Kyiv into its old name.
    return known.toLowerCase() === value.toLowerCase() ? known : value;
  } catch {
    throw new Error(`there is no time zone ${quoted(value)}`);
  }
}

const languageNames = new Intl.DisplayNames("en", { type: "language", fallback: "none" });

function readCountry(value: string | null): string | null {
  if (value === null) return null;
  // Many write UK, which is not in the standard. Neither is XK, for Kosovo, which counts as Serbia here.
  const written = value.toUpperCase();
  const code = { UK: "GB", XK: "RS" }[written] ?? written;
  if (!countries.has(code)) throw new Error(`${quoted(value)} is not the code of a country`);
  return code;
}

function readLanguage(value: string | null): string | null {
  if (value === null) return null;
  // Also en-US, of which en stays.
  const code = /^([a-z]{2})(-[a-z0-9]+)*$/i.exec(value)?.[1]?.toLowerCase();
  if (!code || !languageNames.of(code)) throw new Error(`${quoted(value)} is not the code of a language`);
  // Turns old codes, such as iw, into the new ones. A few of those have three letters.
  const current = new Intl.Locale(code).language;
  return current.length === 2 ? current : code;
}

function readTopics(value: unknown): TopicId[] | null {
  if (value === undefined || value === null) return null;
  if (!Array.isArray(value)) throw new Error("is not a list");
  return [...new Set(value.map(oneOf(Object.keys(topics) as TopicId[])))];
}

function readAddress(value: string): string {
  // Without the slashes, browsers look for the page on our own site.
  const url = /^https?:\/\/(?![/\\])/i.test(value) ? URL.parse(value) : null;
  if (!url) throw new Error(`${quoted(value)} is not an address of a page`);
  if (url.username || url.password) throw new Error("has a name or a password in it");
  // An address that is cut leads elsewhere, so a long one is refused.
  if (url.href.length > longestAddress) throw new Error(`has more than ${longestAddress} characters`);
  return url.href;
}
