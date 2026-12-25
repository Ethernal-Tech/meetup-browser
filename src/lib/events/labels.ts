// How the values of an event are written on the page.
import { sources, type SourceId } from "../sources/catalog";
import { topics, type TopicId } from "./topics";
import { notStated, periods, places, type Facet, type Sort } from "./query";

/** What each filter is called. */
export const facetNames: Record<Facet, string> = {
  topic: "Topic",
  format: "Format",
  country: "Country",
  city: "City",
  language: "Language",
  price: "Price",
  organizer: "Organizer",
  provider: "Event page on",
  source: "Source",
};
export const placeNames: Record<(typeof places)[number], string> = {
  online: "Online or hybrid",
  region: "Serbia & region",
  europe: "Europe",
};
export const periodNames: Record<(typeof periods)[number], string> = {
  today: "Today",
  week: "Next 7 days",
  month: "Next 30 days",
};
export const kindNames = { meetup: "Meetup", conference: "Conference" } as const;
export const formatNames = { online: "Online", "in-person": "In person", hybrid: "Hybrid", unknown: "Not stated" } as const;
export const priceNames = { free: "Free", paid: "Paid", unknown: "Not stated" } as const;

const countryNames = new Intl.DisplayNames("en", { type: "region" });
const languageNames = new Intl.DisplayNames("en", { type: "language" });

/** The browser may not know a code that our lists know. */
const named = (names: Intl.DisplayNames, code: string) => {
  try {
    return names.of(code) ?? code;
  } catch {
    return code;
  }
};

export const countryName = (code: string) => named(countryNames, code);
export const sourceName = (id: string) =>
  Object.hasOwn(sources, id) ? sources[id as SourceId].name : id;

export function labelOf(facet: Facet, value: string): string {
  if (value === notStated) {
    if (facet === "topic") return "No topic yet";
    // Without a site of registration, the page is the event's own.
    return facet === "provider" ? "Own site" : "Not stated";
  }
  if (facet === "topic") return Object.hasOwn(topics, value) ? topics[value as TopicId] : value;
  // The value may be anything that stands in the address, a name of Object's own too.
  if (facet === "format") return Object.hasOwn(formatNames, value) ? formatNames[value as keyof typeof formatNames] : value;
  if (facet === "price") return Object.hasOwn(priceNames, value) ? priceNames[value as keyof typeof priceNames] : value;
  if (facet === "country") return countryName(value);
  if (facet === "language") return named(languageNames, value);
  if (facet === "source") return sourceName(value);
  return value;
}

const alphabetical = ["A–Z", "Z–A"] as const;
/** How each order reads, the ascending one first. */
export const sortWords: Record<Sort, readonly [ascending: string, descending: string]> = {
  date: ["Soonest first", "Latest first"],
  title: alphabetical,
  kind: alphabetical,
  topic: alphabetical,
  format: alphabetical,
  place: ["Country, then city (A–Z)", "Country, then city (Z–A)"],
  source: alphabetical,
  price: alphabetical,
  language: alphabetical,
};
