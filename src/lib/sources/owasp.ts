import { parse } from "yaml";
import { countryCode } from "./country-names";
import { gather, type Reading } from "./gather";

interface Conference {
  name: string;
  "start-date": string;
  /** "April 30 - May 2, 2027" */
  dates?: string;
  url?: string;
  "optional-text"?: string;
}

function dayOf(month: string, day: string, year: string): string | null {
  const date = new Date(`${month} ${day}, ${year} UTC`);
  return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10);
}

/** The first and the last day of what the page of OWASP shows. */
function daysOf(dates: string): [string | null, string | null] {
  const [, month, first, lastMonth, last, year] =
    /^([A-Z][a-z]+) (\d{1,2})(?: *[-–] *(?:([A-Z][a-z]+) )?(\d{1,2}))?, (\d{4})$/.exec(dates.trim()) ?? [];
  if (!month || !first || !year) return [null, null];
  return [dayOf(month, first, year), last ? dayOf(lastMonth ?? month, last, year) : null];
}

/** "… - Vienna, Austria". A state such as "Atlanta, GA" does not say which country it is in. */
function placeIn(name: string) {
  const [, city, country] = / [-–] ([^,]+), ([^,]+)$/.exec(name) ?? [];
  const code = country ? countryCode(country) : null;
  return code && city ? { city, country: code } : null;
}

export function readOwasp(yaml: string): Reading {
  const categories: { events?: Conference[] }[] = parse(yaml, { schema: "failsafe" });
  if (!Array.isArray(categories)) throw new Error("the answer is not a list");
  return gather(
    categories.flatMap(({ events }) => (Array.isArray(events) ? events : [])),
    (row, warn) => {
      const startsAt = row["start-date"];
      const [first, last] = daysOf(row.dates ?? "");
      if (first && first !== startsAt) {
        warn("startsAt: the two dates disagree,", `${startsAt} and ${row.dates}`);
        return null;
      }
      const place = placeIn(row.name);
      return {
        key: row.name,
        sourceId: "owasp",
        kind: "conference",
        title: row.name,
        description: row["optional-text"],
        startsAt,
        endsAt: last,
        ...place,
        format: /\b(virtual|online)\b/i.test(row.name) ? "online" : place ? "in-person" : "unknown",
        topics: ["security"],
        organizer: "OWASP",
        url: row.url || "https://owasp.org/events/",
      };
    },
  );
}
