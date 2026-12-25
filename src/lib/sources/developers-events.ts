import type { EventFormat } from "../events/types";
import { gather, keysOf, listOf, placeOf, type Reading } from "./gather";
import { topicsOfTags } from "./tags";

interface Conference {
  name: string;
  /** The first and the last day, at midnight UTC */
  date: number[];
  hyperlink: string;
  /** "Grenoble (France) & Online" */
  location: string;
  city: string;
  country: string;
  tags?: { key: string; value: string }[];
}

const languages = new Map(
  `albanian sq,arabic ar,azerbaijani az,bosnian bs,bulgarian bg,catalan ca,chinese zh,croatian hr,czech cs,
  danish da,dutch nl,english en,estonian et,finnish fi,french fr,georgian ka,german de,greek el,hebrew he,
  hindi hi,hungarian hu,indonesian id,italian it,japanese ja,kazakh kk,korean ko,kyrgyz ky,latvian lv,
  lithuanian lt,macedonian mk,nepali ne,norwegian no,polish pl,portuguese pt,romanian ro,russian ru,
  serbian sr,slovak sk,slovenian sl,spanish es,swedish sv,tamil ta,thai th,turkish tr,ukrainian uk,
  uzbek uz,vietnamese vi`
    .split(",")
    .map((pair) => pair.trim().split(" ") as [string, string]),
);

const dayOf = (moment: number) => new Date(moment).toISOString().slice(0, 10);

function keyDay(date: number[] | undefined): string {
  try {
    return dayOf(date![0]!);
  } catch {
    // Such a row is refused later.
    return "";
  }
}

export function readDevelopersEvents(json: string): Reading {
  const rows = listOf<Conference>(json);
  const keys = keysOf(
    rows.map((row) => ({ url: row?.hyperlink, name: row?.name, day: keyDay(row?.date) })),
  );
  return gather(
    rows.map((row, i) => ({ ...row, key: keys[i]! })),
    (row, warn) => {
      const online = row.city === "Online" || row.country === "Online";
      const both = /& *Online/i.test(row.location);
      const format: EventFormat = online ? "online" : both ? "hybrid" : "in-person";
      const named = (key: string) =>
        (row.tags ?? []).filter((tag) => tag.key === key).map(({ value }) => value);
      return {
        key: row.key,
        sourceId: "developers-events",
        kind: "conference",
        title: row.name,
        startsAt: dayOf(row.date[0]!),
        endsAt: row.date[1] === undefined ? null : dayOf(row.date[1]),
        ...(online ? {} : placeOf(row.city, row.country, warn)),
        format,
        language: languages.get(named("language")[0] ?? "") ?? null,
        topics: topicsOfTags([...named("tech"), ...named("topic")]),
        url: row.hyperlink,
      };
    },
  );
}
