import { quoted } from "../events/new-event";
import { gather, keysOf, listOf, placeOf, type Reading } from "./gather";
import { topicsOfTags } from "./tags";

interface Conference {
  name: string;
  url: string;
  startDate: string;
  endDate?: string;
  city?: string;
  country?: string;
  online?: boolean;
  /** "EN,FR", the main one first */
  locales?: string;
}

/** The files by their path, such as conferences/2027/security.json. */
export function readConfsTech(files: ReadonlyMap<string, string>): Reading {
  const problems: string[] = [];
  const rows = [...files].flatMap(([path, json]) => {
    try {
      const topic = path.slice(path.lastIndexOf("/") + 1).replace(/\.json$/, "");
      return listOf<Conference>(json).map((row) => ({ ...row, topic }));
    } catch {
      problems.push(`${quoted(path)} is not a list`);
      return [];
    }
  });
  const keys = keysOf(rows.map(({ url, name, startDate }) => ({ url, name, day: String(startDate) })));
  const reading = gather(
    rows.map((row, i) => ({ ...row, key: keys[i]! })),
    (row, warn) => ({
      key: row.key,
      sourceId: "confs-tech",
      kind: "conference",
      title: row.name,
      startsAt: row.startDate,
      endsAt: row.endDate,
      ...placeOf(row.city, row.country, warn),
      format: row.online ? (row.city ? "hybrid" : "online") : row.city ? "in-person" : "unknown",
      language: row.locales?.split(",")[0],
      topics: topicsOfTags([row.topic]),
      url: row.url,
    }),
  );
  return { events: reading.events, problems: [...problems, ...reading.problems] };
}
