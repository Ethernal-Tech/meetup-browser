import type { EventFormat } from "../events/types";
import { gather, placeOf, plainText, type Reading } from "./gather";

interface Item {
  "@type"?: string;
  name: string;
  /** "Testing / QA conference in Belgrade, Serbia". Only the kind is read from it, it is never kept. */
  description?: string;
  eventAttendanceMode?: string;
  eventStatus?: string;
  startDate: string;
  endDate?: string;
  url: string;
  location?: { address?: { addressLocality?: string; addressRegion?: string } };
}

const formats: [string, EventFormat][] = [
  ["Online", "online"],
  ["Mixed", "hybrid"],
  ["Offline", "in-person"],
];

/** Midnight stands for a day whose hour is not known. */
const timeOf = (time: string) => time.replace(/T00:00:00(\.0+)?(Z|\+00:00)$/, "");

/** Its pages of meetups. There are no terms, so only facts are taken: name, day, place and address. */
export function readDevEvents(pages: readonly string[]): Reading {
  const items = pages.flatMap((page) =>
    [...page.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/g)].flatMap(([, json]) => {
      try {
        return [JSON.parse(json!) as Item];
      } catch {
        return [];
      }
    }),
  );
  const events = items.filter((item) => String(item?.["@type"]).endsWith("Event"));
  if (events.length === 0) throw new Error("the pages have no events");
  return gather(events, (item, warn) => {
    if (/Cancelled|Postponed/.test(item.eventStatus ?? "")) return null;
    const { addressLocality, addressRegion } = item.location?.address ?? {};
    return {
      key: new URL(item.url).pathname,
      sourceId: "dev-events",
      kind: /\bconference\b/i.test(item.description ?? "") ? "conference" : "meetup",
      title: plainText(item.name),
      startsAt: timeOf(item.startDate),
      endsAt: item.endDate ? timeOf(item.endDate) : null,
      ...placeOf(addressLocality, addressRegion, warn),
      format: formats.find(([mode]) => item.eventAttendanceMode?.includes(`/${mode}Event`))?.[1] ?? "unknown",
      url: item.url,
    };
  });
}
