// A calendar file of events, after RFC 5545.
import { countryName } from "./labels";
import { linkOf } from "./link";
import type { MergedEvent } from "./types";

const bytes = new TextEncoder();
/** Lines of at most 75 octets; the next ones begin with a space. No character is split. */
function folded(line: string): string {
  let result = "";
  let used = 0;
  for (const character of line) {
    const size = bytes.encode(character).length;
    if (used + size > 75) {
      result += "\r\n ";
      used = 1;
    }
    result += character;
    used += size;
  }
  return result;
}

/** A text of a source, which must not end its line or its value. */
const escaped = (text: string) =>
  text
    .replace(/[\\;,]/g, "\\$&")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replace(/[\x00-\x1f\x7f]/g, " ");

const moment = (time: number) => new Date(time).toISOString().replace(/[-:]|\.\d{3}/g, "");
const date = (day: string) => day.slice(0, 10).replaceAll("-", "");
const hasHour = (time: string) => time.length > 10;

function timesOf({ startsAt, endsAt }: MergedEvent): string[] {
  if (!hasHour(startsAt)) {
    const last = endsAt && endsAt.slice(0, 10) > startsAt ? endsAt.slice(0, 10) : startsAt;
    const after = new Date(Date.parse(`${last}T00:00:00Z`) + 86_400_000).toISOString();
    return [`DTSTART;VALUE=DATE:${date(startsAt)}`, `DTEND;VALUE=DATE:${date(after)}`];
  }
  const start = Date.parse(startsAt);
  const end = endsAt && hasHour(endsAt) ? Date.parse(endsAt) : NaN;
  return [`DTSTART:${moment(start)}`, ...(end > start ? [`DTEND:${moment(end)}`] : [])];
}

function eventOf(event: MergedEvent, stamp: string): string[] {
  const { id, title, venue, city, country, url } = event;
  const place = [venue, city, country && countryName(country)].filter(Boolean).join(", ");
  // Written as it is, so one that could end its line is left out.
  const link = linkOf(url) && !/[\x00-\x20\x7f]/.test(url) ? url : null;
  return [
    "BEGIN:VEVENT",
    `UID:${id}@meetup-browser`,
    `DTSTAMP:${stamp}`,
    ...timesOf(event),
    `SUMMARY:${escaped(title)}`,
    ...(place ? [`LOCATION:${escaped(place)}`] : []),
    ...(link ? [`URL:${link}`] : []),
    "END:VEVENT",
  ];
}

export function calendarOf(events: readonly MergedEvent[], now: Date): string {
  const stamp = moment(now.getTime());
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Meetup Browser//EN",
    ...events.flatMap((event) => eventOf(event, stamp)),
    "END:VCALENDAR",
  ]
    .map((line) => `${folded(line)}\r\n`)
    .join("");
}
