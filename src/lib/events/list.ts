// The filters, the order and the pages of the list. All in the browser.
import {
  countryName,
  facetNames,
  formatNames,
  kindNames,
  labelOf,
  periodNames,
  placeNames,
  priceNames,
  sourceName,
} from "./labels";
import { facets, notStated, places, type Facet, type Query, type Sort } from "./query";
import { groupOf, topicGroups, topics, type TopicGroup } from "./topics";
import { eventFormats, type MergedEvent } from "./types";

/** The visitor's day and time zone. */
export interface Clock {
  today: string;
  zone: string;
}

/** Serbia and its neighbours. */
const region = new Set(["RS", "BA", "HR", "ME", "MK", "SI", "AL", "BG", "RO", "HU"]);
export const regionCountries: readonly string[] = [...region];
const europe = new Set(
  `AD AL AT AX BA BE BG BY CH CY CZ DE DK EE ES FI FO FR GB GG GI GR HR HU IE IM IS IT JE LI LT LU LV MC MD ME MK
  MT NL NO PL PT RO RS RU SE SI SJ SK SM UA VA`.split(/\s+/),
);

const formats = new Map<string, Intl.DateTimeFormat>();
/** The day and the hour of a moment in a zone. */
function at(time: string, zone: string): { day: string; hour: string } {
  let format = formats.get(zone);
  if (!format) {
    format = new Intl.DateTimeFormat("en-CA", {
      timeZone: zone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    });
    formats.set(zone, format);
  }
  const part = Object.fromEntries(format.formatToParts(new Date(time)).map(({ type, value }) => [type, value]));
  return { day: `${part.year}-${part.month}-${part.day}`, hour: `${part.hour}:${part.minute}` };
}

const hasHour = (time: string) => time.length > 10;
/** A day without an hour is the same day everywhere. */
export const localDay = (time: string, zone: string) => (hasHour(time) ? at(time, zone).day : time);

export const dayOf = (moment: Date, zone: string) => at(moment.toISOString(), zone).day;

const addDays = (day: string, days: number) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

const month = new Intl.DateTimeFormat("en", { month: "short", timeZone: "UTC" });
export function written(day: string, { withMonth = true, withYear = true } = {}): string {
  const [year, , date] = day.split("-");
  const moment = new Date(`${day}T00:00:00Z`);
  // A date field takes a year of six digits, which is no day that can be written.
  if (Number.isNaN(moment.getTime())) return day;
  const name = withMonth ? ` ${month.format(moment)}` : "";
  return `${Number(date)}${name}${withYear ? ` ${year}` : ""}`;
}

export function whenText(event: MergedEvent, zone: string): string {
  const first = localDay(event.startsAt, zone);
  const last = event.endsAt ? localDay(event.endsAt, zone) : first;
  if (first === last) {
    return hasHour(event.startsAt) ? `${written(first)}, ${at(event.startsAt, zone).hour}` : written(first);
  }
  const sameYear = first.slice(0, 4) === last.slice(0, 4);
  const sameMonth = first.slice(0, 7) === last.slice(0, 7);
  return `${written(first, { withMonth: !sameMonth, withYear: !sameYear })} – ${written(last)}`;
}

/** It began on an earlier day and is not over, so its date alone would look like a past one. */
export function onNow({ startsAt, endsAt }: MergedEvent, { today, zone }: Clock): boolean {
  return localDay(startsAt, zone) < today && localDay(endsAt ?? startsAt, zone) >= today;
}

/** The place as it is shown, or `null`. */
export function placeText({ city, country, format }: MergedEvent): string | null {
  const place = [city, country && countryName(country)].filter(Boolean).join(", ");
  return place || (format === "online" ? "Online" : null);
}

/** Every id that the event is found by. */
export function idsOf(event: MergedEvent): string[] {
  return [event.id, ...(event.alsoIds ?? [])];
}

export function valuesOf(event: MergedEvent, facet: Facet): string[] {
  if (facet === "topic") return event.topics ?? [notStated];
  if (facet === "source") return [event.sourceId, ...event.alsoIn];
  // An online event is in no country, which is not the same as one that is not stated.
  if (facet === "country" && !event.country && event.format === "online") return [];
  return [event[facet] ?? notStated];
}

/** Without accents and in small letters, one space before every word. */
export const wordsOf = (text: string) =>
  ` ${text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .join(" ")} `;

const searched = new WeakMap<MergedEvent, string>();
function textOf(event: MergedEvent): string {
  let text = searched.get(event);
  if (text === undefined) {
    text = wordsOf(
      [
        event.title,
        event.description,
        event.organizer,
        event.venue,
        event.city,
        event.country && countryName(event.country),
        ...(event.topics ?? []).map((topic) => topics[topic]),
      ].join(" "),
    );
    searched.set(event, text);
  }
  return text;
}

const isIn: Record<(typeof places)[number], (event: MergedEvent) => boolean> = {
  online: ({ format }) => format === "online" || format === "hybrid",
  region: ({ country }) => region.has(country ?? ""),
  europe: ({ country }) => europe.has(country ?? ""),
};

/**
 * Chosen topics of one group add up, and every group with a choice must match. An event that is not
 * sorted passes only when that is chosen. `skip` leaves the choices of one group out.
 */
function topicMatcher(chosen: readonly string[], skip?: TopicGroup): (event: MergedEvent) => boolean {
  if (chosen.length === 0) return () => true;
  const unsorted = chosen.includes(notStated);
  const groups = new Map<TopicGroup, Set<string>>();
  for (const value of chosen) {
    const group = groupOf(value);
    if (group) groups.set(group, (groups.get(group) ?? new Set()).add(value));
  }
  // Only words that are no topic: nothing has them.
  const nothing = groups.size === 0;
  if (skip) groups.delete(skip);
  const wanted = [...groups.values()];
  return ({ topics: of }) => {
    if (of === null) return unsorted;
    return !nothing && wanted.every((values) => of.some((topic) => values.has(topic)));
  };
}

/** The filters alone, not the picks. `skip` leaves one out; the quick places and the countries are one, "country". */
function matcher(query: Query, clock: Clock, skip?: Facet): (event: MergedEvent) => boolean {
  // Each word starts a word of the event, so "ai" does not find "maintain".
  const wanted = wordsOf(query.text).trim().split(" ").filter(Boolean);
  const chosen = (Object.entries(query.selected) as [Facet, string[]][])
    .filter(([facet, values]) => facet !== skip && facet !== "country" && facet !== "topic" && values.length > 0)
    .map(([facet, values]) => [facet, new Set(values)] as const);
  const countries = new Set(skip === "country" ? [] : query.selected.country);
  const where = skip === "country" ? [] : query.where;
  const anywhere = where.length === 0 && countries.size === 0;
  const days = { today: 0, week: 6, month: 29 } as const;
  const from = query.from ?? (query.when ? clock.today : null);
  const to = query.to ?? (query.when ? addDays(clock.today, days[query.when]) : null);

  const hasTopics = topicMatcher(skip === "topic" ? [] : (query.selected.topic ?? []));

  return (event) => {
    // It belongs to none of the topics.
    if (event.topics?.length === 0 || !hasTopics(event)) return false;
    const first = localDay(event.startsAt, clock.zone);
    const last = event.endsAt ? localDay(event.endsAt, clock.zone) : first;
    if (query.past !== last < clock.today) return false;
    if (from && last < from) return false;
    if (to && first > to) return false;
    if (query.kind && event.kind !== query.kind) return false;
    if (!anywhere) {
      const here = where.some((place) => isIn[place](event));
      if (!here && !valuesOf(event, "country").some((value) => countries.has(value))) return false;
    }
    if (chosen.some(([facet, values]) => !valuesOf(event, facet).some((value) => values.has(value)))) return false;
    return wanted.every((word) => textOf(event).includes(word.length > 1 ? ` ${word}` : ` ${word} `));
  };
}

/** What the list is sorted by, or `null` when it is not stated. */
function keyOf(event: MergedEvent, column: Sort, zone: string): string | null {
  if (column === "date") {
    if (!hasHour(event.startsAt)) return event.startsAt;
    const { day, hour } = at(event.startsAt, zone);
    return `${day} ${hour}`;
  }
  if (column === "title") return event.title;
  if (column === "kind") return kindNames[event.kind];
  if (column === "topic") return event.topics?.[0] ? topics[event.topics[0]] : null;
  if (column === "format") return event.format === "unknown" ? null : formatNames[event.format];
  if (column === "place") {
    return event.country || event.city ? `${event.country ? countryName(event.country) : ""} ${event.city ?? ""}` : null;
  }
  if (column === "source") return sourceName(event.sourceId);
  if (column === "language") return event.language && labelOf("language", event.language);
  return event.price === "unknown" ? null : priceNames[event.price];
}

const collator = new Intl.Collator("en", { sensitivity: "base", numeric: true });

/** The events that are found by one of the ids, to come and over alike. */
const among = (ids: ReadonlySet<string>) => (event: MergedEvent) => idsOf(event).some((id) => ids.has(id));

/** What the list holds: a view of saved or picked events, or else what the filters leave. */
function holds(query: Query, clock: Clock, saved: ReadonlySet<string>): (event: MergedEvent) => boolean {
  if (query.saved) return among(saved);
  return query.pick.length > 0 ? among(new Set(query.pick)) : matcher(query, clock);
}

/** The events of the list, in the order of the query. */
export function listOf(
  events: readonly MergedEvent[],
  query: Query,
  clock: Clock,
  saved: ReadonlySet<string> = new Set(),
): MergedEvent[] {
  const direction = query.descending ? -1 : 1;
  const compare = query.sort === "date" ? (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0) : collator.compare;
  return events
    .filter(holds(query, clock, saved))
    .map((event) => ({ event, key: keyOf(event, query.sort, clock.zone), date: keyOf(event, "date", clock.zone)! }))
    .sort((a, b) => {
      // What is not stated is last, in both directions.
      if (a.key === null || b.key === null) {
        if (a.key !== b.key) return a.key === null ? 1 : -1;
      } else {
        const order = compare(a.key, b.key);
        if (order) return order * direction;
      }
      // Then the soonest first, or for past events the latest.
      const byDate = a.date < b.date ? -1 : a.date > b.date ? 1 : 0;
      return byDate * (query.past ? -1 : 1) || (a.event.id < b.event.id ? -1 : 1);
    })
    .map(({ event }) => event);
}

export interface Option {
  value: string;
  label: string;
  count: number;
  /** The name of the group of a topic. */
  group?: string;
}

const groupOrder = Object.keys(topicGroups) as TopicGroup[];
/** Where the group of a topic stands, after all of them for what is no topic. */
const placeOfGroup = (value: string) => {
  const group = groupOf(value);
  return group ? groupOrder.indexOf(group) : groupOrder.length;
};

/**
 * A topic is counted without the choices of its own group, and with those of the others. What is no
 * topic, such as the events that are not sorted, is counted without any.
 */
function topicCounts(events: readonly MergedEvent[], query: Query, counts: Map<string, number>) {
  const chosen = query.selected.topic ?? [];
  const others = new Map<TopicGroup | null, (event: MergedEvent) => boolean>(
    groupOrder.map((group) => [group, chosen.some((value) => groupOf(value)) ? topicMatcher(chosen, group) : () => true]),
  );
  for (const event of events) {
    for (const value of new Set(valuesOf(event, "topic"))) {
      const group = groupOf(value);
      // An event that is not sorted has no group to be narrowed by.
      if (group && !others.get(group)!(event)) continue;
      counts.set(value, (counts.get(value) ?? 0) + 1);
    }
  }
}

/** The values of a filter, each with how many events it would give with the other filters. */
export function facetOptions(events: readonly MergedEvent[], query: Query, clock: Clock, facet: Facet): Option[] {
  // Every topic and format is offered; of the other filters, what the events have.
  const always: readonly string[] = facet === "topic" ? Object.keys(topics) : facet === "format" ? eventFormats : [];
  const counts = new Map<string, number>([...always, ...(query.selected[facet] ?? [])].map((value) => [value, 0]));
  const others = events.filter(matcher(query, clock, facet));
  if (facet === "topic") topicCounts(others, query, counts);
  else {
    for (const event of others) {
      for (const value of new Set(valuesOf(event, facet))) counts.set(value, (counts.get(value) ?? 0) + 1);
    }
  }
  return [...counts]
    .map(([value, count]): Option => {
      const group = facet === "topic" ? groupOf(value) : null;
      return { value, label: labelOf(facet, value), count, ...(group && { group: topicGroups[group].name }) };
    })
    .sort(
      (a, b) =>
        Number(a.value === notStated) - Number(b.value === notStated) ||
        (facet === "topic" ? placeOfGroup(a.value) - placeOfGroup(b.value) : 0) ||
        collator.compare(a.label, b.label),
    );
}

/** The quick places, each with how many events it would give if no place were chosen. */
export function placeOptions(events: readonly MergedEvent[], query: Query, clock: Clock): Option[] {
  const found = events.filter(matcher(query, clock, "country"));
  return places.map((place) => ({ value: place, label: placeNames[place], count: found.filter(isIn[place]).length }));
}

export interface Chosen {
  of: "kind" | "text" | Facet | "where" | "when" | "from" | "to" | "pick" | "saved";
  value: string;
  label: string;
  /** What takes it off. */
  next: Partial<Query>;
}

/** Each choice that narrows the list. */
export function chosenFilters(query: Query): Chosen[] {
  const chosen: Chosen[] = [];
  const add = (of: Chosen["of"], value: string, label: string, next: Partial<Query>) =>
    chosen.push({ of, value, label, next });

  // The other filters do not apply to a view, so none of them narrows the list.
  if (query.saved) {
    add("saved", "", "My list", { saved: false });
    return chosen;
  }
  if (query.pick.length > 0) {
    add("pick", "", "AI picks", { pick: [] });
    return chosen;
  }
  if (query.kind) add("kind", query.kind, `Type: ${kindNames[query.kind]}`, { kind: null });
  if (query.text) add("text", query.text, `Search: “${query.text}”`, { text: "" });
  for (const facet of facets) {
    const name = facet === "country" ? "Place" : facetNames[facet];
    for (const value of query.selected[facet] ?? []) {
      const rest = query.selected[facet]!.filter((one) => one !== value);
      add(facet, value, `${name}: ${labelOf(facet, value)}`, { selected: { ...query.selected, [facet]: rest } });
    }
  }
  for (const place of query.where) {
    add("where", place, `Place: ${placeNames[place]}`, { where: query.where.filter((one) => one !== place) });
  }
  if (query.when) add("when", query.when, `When: ${periodNames[query.when]}`, { when: null });
  if (query.from) add("from", query.from, `From: ${written(query.from)}`, { from: null });
  if (query.to) add("to", query.to, `To: ${written(query.to)}`, { to: null });
  return chosen;
}

/** The filter that a choice belongs to. The quick places and the countries are one. */
function filterOf({ of }: Chosen): Facet | null {
  if (of === "where" || of === "country") return "country";
  return (facets as readonly string[]).includes(of) ? (of as Facet) : null;
}

/**
 * Each chosen filter, with what takes it off and how many events that would give. An address can name
 * hundreds of values, so the values of one filter are counted in one pass over the events.
 */
export function removals(
  events: readonly MergedEvent[],
  query: Query,
  clock: Clock,
  saved: ReadonlySet<string> = new Set(),
) {
  const chosen = chosenFilters(query);
  const keyOf = (of: string, value: string) => `${of} ${value}`;
  const counted = new Map<string, number>();

  for (const filter of new Set(chosen.map(filterOf))) {
    const together = chosen.filter((one) => filterOf(one) === filter);
    if (!filter || together.length < 2) continue;
    if (filter === "topic") {
      // The topics of a group narrow the others, so they do not add up as the values of one filter do.
      // A word that is no topic changes nothing beside others, and there can be hundreds of them.
      const now = events.filter(matcher(query, clock)).length;
      for (const { of, value } of together) {
        if (!groupOf(value) && value !== notStated) counted.set(keyOf(of, value), now);
      }
      continue;
    }
    // Values of one filter add up: without one of them, what matched only that one is gone.
    let any = 0;
    const only = new Map<string, number>();
    const values = new Set(query.selected[filter]);
    for (const event of events.filter(matcher(query, clock, filter))) {
      const hits = [...new Set(valuesOf(event, filter))]
        .filter((value) => values.has(value))
        .map((value) => keyOf(filter, value));
      if (filter === "country") {
        for (const place of query.where) if (isIn[place](event)) hits.push(keyOf("where", place));
      }
      if (hits.length > 0) any++;
      if (hits.length === 1) only.set(hits[0]!, (only.get(hits[0]!) ?? 0) + 1);
    }
    for (const { of, value } of together) counted.set(keyOf(of, value), any - (only.get(keyOf(of, value)) ?? 0));
  }

  return chosen.map(({ of, value, label, next }) => ({
    of,
    value,
    label,
    next,
    // Only counted: sorting for each would be felt.
    count: counted.get(keyOf(of, value)) ?? events.filter(holds({ ...query, ...next }, clock, saved)).length,
  }));
}

export function pageOf<T>(found: readonly T[], query: Pick<Query, "page" | "size">) {
  const pages = Math.max(1, Math.ceil(found.length / query.size));
  const page = Math.min(query.page, pages);
  const start = (page - 1) * query.size;
  const items = found.slice(start, start + query.size);
  return { items, page, pages, total: found.length, from: items.length ? start + 1 : 0, to: start + items.length };
}
