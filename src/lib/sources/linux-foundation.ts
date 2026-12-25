import { gather, listOf, placeOf, plainText, type Reading } from "./gather";

interface Conference {
  id: number;
  name: string;
  description: string;
  /** 2027/6/8 */
  date_start: string;
  date_end: string;
  external_url: string;
  location: { city: string; country: string; virtual: boolean };
  url: string;
}

const dayOf = (date: string) =>
  date
    .split("/")
    .map((part) => part.padStart(2, "0"))
    .join("-");

export function readLinuxFoundation(json: string): Reading {
  return gather(listOf<Conference>(json), ({ location, ...row }, warn) => ({
    key: typeof row.id === "number" ? String(row.id) : "",
    sourceId: "linux-foundation",
    kind: "conference",
    title: plainText(row.name),
    description: plainText(row.description),
    startsAt: dayOf(row.date_start),
    endsAt: row.date_end ? dayOf(row.date_end) : null,
    ...placeOf(location.city, location.country, warn),
    format: location.virtual ? (location.city ? "hybrid" : "online") : location.city ? "in-person" : "unknown",
    organizer: "Linux Foundation",
    url: row.external_url || row.url,
  }));
}
