// One event that several sources list is one event here.
import { sourceIds } from "../sources/catalog";
import type { ListedEvent, MergedEvent } from "./types";

/** The first and the last day, as the place counts them. */
export const firstDay = ({ startsAt }: ListedEvent) => startsAt.slice(0, 10);
export const lastDay = ({ startsAt, endsAt }: ListedEvent) => (endsAt ?? startsAt).slice(0, 10);

/** How many days apart two lists may put the start of one event. */
const NEAR_DAYS = 2;

/** Parts of an address that only say where the reader came from. */
const tracking = /^(utm_.*|ref|fbclid|gclid|mc_cid|mc_eid)$/i;

/** An address as it is compared, never as it is shown. */
export function addressOf(address: string): string {
  const url = new URL(address);
  for (const name of [...url.searchParams.keys()]) if (tracking.test(name)) url.searchParams.delete(name);
  url.searchParams.sort();
  const path = url.pathname.replace(/\/+$/, "");
  // Some sites name their page after the "#". Else it is only a place on the page.
  const page = /^#[/!]/.test(url.hash) ? url.hash : "";
  return `${url.host.replace(/^www\./, "")}${path}${url.search}${page}`;
}

/** Only the letters and digits, without accents. */
const plain = (text: string) =>
  text
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");

/** A title without its year, which some lists write and some do not. */
export const nameOf = (title: string) => plain(title.replace(/\b20\d\d\b|['’]\d\d\b/g, ""));

const agree = (a: string | null, b: string | null) => a === null || b === null || plain(a) === plain(b);
const samePlace = (a: ListedEvent, b: ListedEvent) => agree(a.city, b.city) && agree(a.country, b.country);

const overlap = (a: ListedEvent, b: ListedEvent) => firstDay(a) <= lastDay(b) && firstDay(b) <= lastDay(a);
const near = (a: ListedEvent, b: ListedEvent) =>
  Math.abs(Date.parse(firstDay(a)) - Date.parse(firstDay(b))) <= NEAR_DAYS * 86_400_000;

/** The end of `other` in the form of the start of `event`, or nothing. */
function endFrom(event: ListedEvent, other: ListedEvent): string | null {
  if (other.endsAt === null) return null;
  if (event.startsAt.length === 10) {
    const end = other.endsAt.slice(0, 10);
    return end >= event.startsAt ? end : null;
  }
  const fits = other.endsAt.length > 10 && Date.parse(other.endsAt) >= Date.parse(event.startsAt);
  return fits ? other.endsAt : null;
}

/** Gives `event` what it left out and `other` knows. */
function fill(event: MergedEvent, other: ListedEvent) {
  if (samePlace(event, other)) {
    event.city ??= other.city;
    event.country ??= other.country;
    event.venue ??= other.venue;
    event.timezone ??= other.timezone;
  }
  // We check our own entries: one without an end lasts a day.
  if (event.sourceId !== "local") event.endsAt ??= endFrom(event, other);
  event.description ??= other.description;
  event.organizer ??= other.organizer;
  event.language ??= other.language;
  if (event.format === "unknown") event.format = other.format;
  if (event.price === "unknown") event.price = other.price;
  if (other.topics) event.topics = [...new Set([...(event.topics ?? []), ...other.topics])];
  // Never `provider`: it belongs to the address, which stays.
  event.alsoIn.push(other.sourceId);
  (event.alsoIds ??= []).push(other.id);
}

/**
 * Two events are one when they have the same address at the same time, or the same title near the
 * same day in a place that can be the same. Two of one source are always two.
 */
export function merge(events: readonly ListedEvent[]): MergedEvent[] {
  const order = (event: ListedEvent) => sourceIds.indexOf(event.sourceId as (typeof sourceIds)[number]);
  const merged: MergedEvent[] = [];
  const byAddress = new Map<string, MergedEvent[]>();
  const byName = new Map<string, MergedEvent[]>();
  const add = (map: Map<string, MergedEvent[]>, key: string, event: MergedEvent) => {
    const known = map.get(key);
    if (!known) map.set(key, [event]);
    else if (!known.includes(event)) known.push(event);
  };

  for (const event of [...events].sort((a, b) => order(a) - order(b))) {
    const address = addressOf(event.url);
    const name = nameOf(event.title);
    const free = (one: MergedEvent) => one.sourceId !== event.sourceId && !one.alsoIn.includes(event.sourceId);
    let found =
      byAddress.get(address)?.find((one) => free(one) && overlap(one, event)) ??
      (name ? byName.get(name)?.find((one) => free(one) && near(one, event) && samePlace(one, event)) : undefined);
    if (found) {
      fill(found, event);
    } else {
      found = { ...event, alsoIn: [] };
      merged.push(found);
    }
    add(byAddress, address, found);
    if (name) add(byName, name, found);
  }
  return merged;
}
