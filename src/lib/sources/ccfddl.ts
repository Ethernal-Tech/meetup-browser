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
  const before = flat.slice(0, year.index);
  // A range that names both of its years would get the last one for its first day.
  if (/20\d\d/.test(before)) return null;
  const range = before.split(/,| and |&/)[0]!.trim();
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

const cut = (value: unknown) => (typeof value === "string" ? value.slice(0, 1_000) : value);

/** The conferences of the years from `fromYear` on. */
export function readCcfddl(yaml: string, fromYear: number): Reading {
  const rows = rowsOf<Series>(yamlList(yaml)).flatMap((series) => {
    if (!Array.isArray(series?.confs)) return [];
    // Once for a series, not for each of its conferences: a long text would be cleaned thousands of times.
    const hint = typeof series.sub === "string" && Object.hasOwn(hints, series.sub) ? hints[series.sub]! : null;
    const about = { name: cut(series.title), description: cut(series.description), hint };
    return rowsOf<Conference>(series.confs).map((conference) => ({ ...about, conference }));
  });
  return gather(rows, ({ name, description, hint, conference }, warn) => {
    const { id, year, link, date, place } = conference;
    if (noDay(date)) return null;
    const said = (value: unknown) => (typeof value === "string" ? value : "");
    if (!/^\d{4}$/.test(said(year))) {
      warn("no year, at", said(id));
      return null;
    }
    if (Number(year) < fromYear) return null;
    if (typeof name !== "string" || !name) {
      warn("a series without a name, at", said(id));
      return null;
    }
    const days = typeof date === "string" ? daysOf(date) : null;
    return {
      key: id || `${name} ${year}`,
      sourceId: "ccfddl",
      kind: "conference",
      title: `${name} ${year}`,
      description: description as string | undefined,
      // What cannot be read goes on as it is, and is named as a fault.
      startsAt: days ? days[0] : date!,
      endsAt: days?.[1],
      ...placeInLine(place, warn),
      topics: hint ? [hint] : null,
      url: link,
    };
  });
}
