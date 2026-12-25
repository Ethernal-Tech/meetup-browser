import type { TopicId } from "../events/topics";
import { gather, rowsOf, type Reading } from "./gather";
import { noDay, placeInLine } from "./open-data";
import { yamlList } from "./yaml";

interface Conference {
  id?: string;
  year: string;
  link: string;
  /** Free text, such as "January 21-24 (in-person) and 27-28 (virtual), 2025" */
  date?: string;
  place?: string;
}

interface Series {
  title: string;
  description?: string;
  sub?: string;
  confs?: unknown[];
}

const hints: Record<string, TopicId> = { AI: "ai", SE: "software", SC: "security" };

const months = "january february march april may june july august september october november december".split(
  " ",
);

/** Two digits, or `null` for a word that is no month nor the start of one. */
function monthOf(word: string): string | null {
  const start = word.toLowerCase();
  const at = start.length < 3 ? -1 : months.findIndex((month) => month.startsWith(start));
  return at < 0 ? null : String(at + 1).padStart(2, "0");
}

/** The first and the last day of the first range that is written, or `null` for another form. */
function daysOf(written: string): [string, string | null] | null {
  // No real date is longer, and a longer text could be slow to take apart.
  if (written.length > 200) return null;
  const flat = written
    .replace(/\([^()]*\)/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const year = /,? ?(20\d\d)$/.exec(flat);
  if (!year) return null;
  const range = flat.slice(0, year.index).split(/,| and |&/)[0]!.trim();
  const [, month, first, lastMonth, last] =
    /^([A-Za-z]+)\.? ?(\d{1,2})(?: ?[-–] ?(?:([A-Za-z]+)\.? ?)?(\d{1,2}))?$/.exec(range) ?? [];
  const day = (name: string | undefined, number: string) => {
    const at = monthOf(name ?? "");
    return at && `${year[1]}-${at}-${number.padStart(2, "0")}`;
  };
  const start = first ? day(month, first) : null;
  if (!start) return null;
  const end = last ? day(lastMonth ?? month, last) : null;
  return last && !end ? null : [start, end];
}

/** The conferences of the years from `fromYear` on. */
export function readCcfddl(yaml: string, fromYear: number): Reading {
  const rows = rowsOf<Series>(yamlList(yaml)).flatMap((series) =>
    Array.isArray(series?.confs)
      ? rowsOf<Conference>(series.confs).map((conference) => ({ series, conference }))
      : [],
  );
  return gather(rows, ({ series, conference }, warn) => {
    const { id, year, link, date, place } = conference;
    if (Number(year) < fromYear || noDay(date)) return null;
    const days = typeof date === "string" ? daysOf(date) : null;
    const hint = Object.hasOwn(hints, series.sub ?? "") ? hints[series.sub!]! : null;
    return {
      key: id || `${series.title} ${year}`,
      sourceId: "ccfddl",
      kind: "conference",
      title: `${series.title} ${year}`,
      description: series.description,
      // What cannot be read goes on as it is, and is named as a fault.
      startsAt: days ? days[0] : date!,
      endsAt: days?.[1],
      ...placeInLine(place, warn),
      topics: hint ? [hint] : null,
      url: link,
    };
  });
}
