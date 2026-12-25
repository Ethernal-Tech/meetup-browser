import { gather, keysOf, placeOf, type Reading } from "./gather";
import { edition, noDay, readLists } from "./open-data";

/** What is missing is "". */
interface Conference {
  name: string;
  start?: string;
  end?: string;
  city?: string;
  /** A name, such as "Japan" */
  country?: string;
  link: string;
}

const isDay = (value: unknown) => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);

/** The files of each year. */
export function readRobotics(jsons: readonly string[]): Reading {
  return readLists<Conference>(jsons, (rows) => {
    const keys = keysOf(rows.map((row) => ({ url: row?.link, name: row?.name, day: row?.start })));
    return gather(
      // A row that is nothing stays so, and is named.
      rows.map((row, i) => row && { ...row, key: keys[i]! }),
      (row, warn) => {
        if (noDay(row.start)) return null;
        // Some rows end a year too early.
        const early = isDay(row.end) && isDay(row.start) && row.end! < row.start!;
        const place = placeOf(row.city || undefined, row.country || undefined, warn);
        return {
          key: row.key,
          sourceId: "robotics",
          kind: "conference",
          title: edition(row.name, String(row.start).slice(0, 4)),
          startsAt: row.start!,
          endsAt: early || noDay(row.end) ? null : row.end,
          ...place,
          format: place.city || place.country ? "in-person" : "unknown",
          topics: ["robotics"],
          url: row.link,
        };
      },
    );
  });
}
