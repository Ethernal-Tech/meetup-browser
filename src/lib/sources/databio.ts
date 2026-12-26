import { gather, keysOf, type Reading } from "./gather";
import { edition, noDay, placeInLine, readLists } from "./open-data";

interface Conference {
  id?: string;
  name: string;
  full_name?: string;
  year: number;
  /** "Boston, MA" or "Rende, Calabria, Italy" */
  location?: string;
  start_date?: string;
  end_date?: string;
  link: string;
}

/** The answers for each year. */
export function readDatabio(jsons: readonly string[]): Reading {
  return readLists<Conference>(jsons, (rows) => {
    const keys = keysOf(rows.map((row) => ({ url: row?.link, name: row?.name, day: row?.start_date })));
    return gather(
      // A row that is nothing stays so, and is named.
      rows.map((row, i) => row && { ...row, key: row?.id || keys[i]! }),
      (row, warn) => {
        if (noDay(row.start_date)) return null;
        return {
          key: row.key,
          sourceId: "databio",
          kind: "conference",
          title: edition(row.name, String(row.start_date).slice(0, 4)),
          description: row.full_name,
          startsAt: row.start_date!,
          endsAt: noDay(row.end_date) ? null : row.end_date,
          ...placeInLine(row.location, warn),
          url: row.link,
        };
      },
    );
  });
}
