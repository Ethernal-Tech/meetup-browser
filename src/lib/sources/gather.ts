// What all readers share. Every value of a row may have another type than its interface says.
import { newEvent, quoted } from "../events/new-event";
import type { EventDraft, ListedEvent } from "../events/types";
import { countryCode } from "./country-names";

export interface Reading {
  events: ListedEvent[];
  /** Safe for a log. Most of them name an event that was left out. */
  problems: string[];
  /** Some of the source could not be read, so that what is missing may well still be there. */
  partial?: boolean;
}

/** Says that a value was left out. */
export type Warn = (problem: string, value: string) => void;

/**
 * Makes events of the rows of a source. One wrong row never stops the others. `toDraft` gives `null`
 * for a row that is not meant for us.
 */
export function gather<Row>(
  rows: readonly Row[],
  toDraft: (row: Row, warn: Warn) => EventDraft | null,
): Reading {
  const events = new Map<string, ListedEvent>();
  const problems: string[] = [];
  rows.forEach((row, i) => {
    const warnings: string[] = [];
    let draft: EventDraft | null;
    let made: ReturnType<typeof newEvent> | null;
    try {
      draft = toDraft(row, (problem, value) => warnings.push(`${problem} ${quoted(value)}`));
      made = draft && newEvent({ ...draft, provider: draft.provider ?? providerOf(draft.url) });
    } catch {
      problems.push(`row ${i + 1} cannot be read`);
      return;
    }
    const title = quoted(draft?.title ?? (row as { name?: unknown } | null)?.name);
    problems.push(...warnings.map((warning) => `${title}: ${warning}`));
    if (!made) return;
    if (!made.ok) {
      problems.push(`${title}: ${made.problems.join("; ")}`);
      return;
    }
    const { event } = made;
    const known = events.get(event.id);
    if (!known) events.set(event.id, event);
    else if (event.topics) known.topics = [...new Set([...(known.topics ?? []), ...event.topics])];
  });
  return { events: [...events.values()], problems };
}

const providers: [RegExp, string][] = [
  [/(^|\.)meetup\.com$/, "Meetup"],
  [/^(www\.)?(lu\.ma|luma\.com)$/, "Luma"],
  [/^(www\.)?eventbrite\.[a-z.]{2,6}$/, "Eventbrite"],
  [/^dev\.events$/, "dev.events"],
  [/^gdg\.community\.dev$/, "Google Developer Groups"],
  [/^(www\.)?startupgrind\.com$/, "Startup Grind"],
  [/(^|\.)glueup\.com$/, "Glue Up"],
  [/^ti\.to$/, "Tito"],
  [/^(www\.)?linkedin\.com$/, "LinkedIn"],
];

export function providerOf(address: string): string | null {
  const host = URL.parse(address)?.hostname ?? "";
  return providers.find(([pattern]) => pattern.test(host))?.[1] ?? null;
}

/** The rows of an answer. Anything else than a list means that the source has changed. */
export function listOf<Row>(json: string): Row[] {
  const rows: unknown = JSON.parse(json);
  if (!Array.isArray(rows)) throw new Error("the answer is not a list");
  return rowsOf(rows);
}

/** Anything else than an object becomes `null`, which `gather` then names as a wrong row. */
export const rowsOf = <Row>(rows: readonly unknown[]): Row[] =>
  rows.map((row) => (typeof row === "object" ? row : null) as Row);

/**
 * For sources that give their events no id. With only the year, an event keeps its key when its day
 * moves. Of two editions in one year each has its day in the key.
 */
export function keysOf(found: readonly { url: unknown; name: unknown; day: unknown }[]): string[] {
  const word = (value: unknown) => (typeof value === "string" ? value : "");
  const rows = found.map(({ url, name, day }) => ({ url: word(url), name: word(name), day: word(day) }));
  const days = new Map<string, Set<string>>();
  const short = rows.map(({ url, name, day }) => {
    const key = `${url} ${name} ${day.slice(0, 4)}`;
    days.set(key, (days.get(key) ?? new Set()).add(day));
    return key;
  });
  return rows.map(({ url, name, day }, i) =>
    days.get(short[i]!)!.size > 1 ? `${url} ${name} ${day}` : short[i]!,
  );
}

/** The code of a country, and a city without its state, which is written "Austin, TX". */
export function placeOf(city: string | undefined, country: string | undefined, warn: Warn) {
  const code = country ? countryCode(country) : null;
  if (country && !code) warn("unknown country", country);
  return { city: city?.replace(/, *[A-Z]{2,3}$/, "") || null, country: code };
}

const entities = new Map([
  ["amp", "&"],
  ["lt", "<"],
  ["gt", ">"],
  ["quot", '"'],
  ["apos", "'"],
  ["nbsp", " "],
]);

/** For sources whose texts are HTML. */
export const plainText = (html: string) =>
  html
    .replace(/<[^<>]*>/g, " ")
    .replace(/&(?:#(\d{1,7})|#x([\da-f]{1,6})|([a-z]+));/gi, (all, decimal, hex, name) => {
      if (name) return entities.get(name.toLowerCase()) ?? all;
      const code = decimal ? Number(decimal) : parseInt(hex, 16);
      return code <= 0x10ffff ? String.fromCodePoint(code) : all;
    });
