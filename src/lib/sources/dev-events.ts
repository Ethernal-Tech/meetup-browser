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

/** Without a regular expression, because one can take minutes on a hostile page. */
const jsonLdOf = (page: string): Item[] =>
  page.split("</script>").flatMap((part) => {
    const start = part.indexOf("<script");
    const end = part.indexOf(">", start);
    if (start < 0 || end < 0 || !part.slice(start, end).includes("application/ld+json")) return [];
    try {
      return [JSON.parse(part.slice(end + 1)) as Item];
    } catch {
      return [];
    }
  });

/** Both must be days, or both hours. */
function timesOf(start: string, end: string | undefined) {
  const [startsAt, endsAt] = [timeOf(start), end ? timeOf(end) : null];
  const isDay = (time: string) => time.length === 10;
  if (!endsAt || isDay(startsAt) === isDay(endsAt)) return { startsAt, endsAt };
  return { startsAt, endsAt: isDay(startsAt) ? endsAt.slice(0, 10) : null };
}

/** Its pages of meetups. There are no terms, so only facts are taken: name, day, place and address. */
export function readDevEvents(pages: readonly string[]): Reading {
  const items = pages.flatMap(jsonLdOf);
  const events = items.filter((item) => {
    const type: unknown = item?.["@type"];
    return typeof type === "string" && type.endsWith("Event");
  });
  if (events.length === 0) throw new Error("the pages have no events");
  return gather(events, (item, warn) => {
    if (/Cancelled|Postponed/.test(item.eventStatus ?? "")) return null;
    const { addressLocality, addressRegion } = item.location?.address ?? {};
    return {
      key: new URL(item.url).pathname,
      sourceId: "dev-events",
      kind: /\bconference\b/i.test(item.description ?? "") ? "conference" : "meetup",
      title: plainText(item.name),
      ...timesOf(item.startDate, item.endDate),
      ...placeOf(addressLocality, addressRegion, warn),
      format: formats.find(([mode]) => item.eventAttendanceMode?.includes(`/${mode}Event`))?.[1] ?? "unknown",
      url: item.url,
    };
  });
}
