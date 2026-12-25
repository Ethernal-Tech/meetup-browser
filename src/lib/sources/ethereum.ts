import { gather, keysOf, listOf, placeOf, type Reading } from "./gather";
import { knownCode, noDay } from "./open-data";

interface Edition {
  title: string;
  link: string;
  startDate?: string;
  endDate?: string;
  city?: string;
  /** The code of the country */
  country?: string;
  online?: boolean;
  type?: string;
}

export function readEthereum(json: string): Reading {
  const rows = listOf<Edition>(json);
  const keys = keysOf(rows.map((row) => ({ url: row?.link, name: row?.title, day: row?.startDate })));
  return gather(
    // A row that is nothing stays so, and is named.
      rows.map((row, i) => row && { ...row, key: keys[i]! }),
    (row, warn) => {
      // A hackathon is for building, and a popup is a place to live for some weeks.
      if (row.type === "hackathon" || row.type === "popup" || noDay(row.startDate)) return null;
      const code = knownCode(row.country);
      const place = placeOf(row.city, code ? undefined : row.country, warn);
      const country = code ?? place.country;
      return {
        key: row.key,
        sourceId: "ethereum",
        kind: "conference",
        title: row.title,
        startsAt: row.startDate!,
        endsAt: noDay(row.endDate) ? null : row.endDate,
        city: place.city,
        country,
        format: row.online ? "online" : place.city || country ? "in-person" : "unknown",
        topics: ["blockchain"],
        url: row.link,
      };
    },
  );
}
