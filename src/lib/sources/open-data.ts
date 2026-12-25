// What the readers of the open lists share.
import { countries } from "../events/countries";
import type { EventFormat } from "../events/types";
import { listOf, type Reading, type Warn } from "./gather";
import { countryCode } from "./country-names";

/** A source that has no day yet says so in one of these ways, which is no fault of the reader. */
export const noDay = (value: unknown) =>
  value === undefined ||
  value === null ||
  (typeof value === "string" &&
    value.length < 40 &&
    /^(?:|TBD|\d{4}-\d{2}|[A-Za-z]{3,9}\.?,? \d{4})$/.test(value.trim()));

/** "ACM BCB 2027", for an edition whose name does not say which it is. */
export const edition = (name: unknown, year: string) =>
  typeof name === "string" && name && !name.includes(year) ? `${name} ${year}` : (name as string);

const states = new Set(
  "AL AK AZ AR CA CO CT DC DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY".split(
    " ",
  ),
);
// Not Georgia, which is a country too.
const stateNames = new Set(
  "Alabama,Alaska,Arizona,Arkansas,California,Colorado,Connecticut,Delaware,Florida,Hawaii,Idaho,Illinois,Indiana,Iowa,Kansas,Kentucky,Louisiana,Maine,Maryland,Massachusetts,Michigan,Minnesota,Mississippi,Missouri,Montana,Nebraska,Nevada,New Hampshire,New Jersey,New Mexico,New York,North Carolina,North Dakota,Ohio,Oklahoma,Oregon,Pennsylvania,Rhode Island,South Carolina,South Dakota,Tennessee,Texas,Utah,Vermont,Virginia,Washington,West Virginia,Wisconsin,Wyoming".split(
    ",",
  ),
);
const venue = /\b(?:center|centre|auditorium|hotel|university|hall|convention)\b/i;
const alsoOnline = /\( *hybrid *\)|(?:\band\b|&|\/) *(?:online|virtual|hybrid)\b/i;

/** For a place in one line, such as "London, UK (Hybrid)": the country last, a US state instead of it. */
export function placeInLine(
  line: unknown,
  warn: Warn,
): { city: string | null; country: string | null; format: EventFormat } {
  const nowhere = { city: null, country: null, format: "unknown" as const };
  if (typeof line !== "string") return nowhere;
  // Before any other look at it: a long run of spaces can make an expression take hours.
  if (line.length > 300) {
    warn("the place is too long:", line);
    return nowhere;
  }
  if (/^(?:TBD)?$/i.test(line.trim())) return nowhere;
  if (/^ *(?:virtual|online) *$/i.test(line)) return { ...nowhere, format: "online" };
  const parts = line
    .replace(new RegExp(alsoOnline, "gi"), " ")
    .replace(/\([^()]*\)/g, " ")
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  const last = parts.at(-1);
  if (!last) return nowhere;
  const country = states.has(last) || stateNames.has(last) ? "US" : countryCode(last);
  if (!country) warn("unknown country", last);
  const city = parts.slice(0, -1).find((part) => !venue.test(part)) ?? null;
  const format = alsoOnline.test(line) ? "hybrid" : city || country ? "in-person" : "unknown";
  return { city, country, format };
}

/** A code of two letters, as some sources write it, or `null` for anything else. */
export const knownCode = (value: unknown) =>
  typeof value === "string" && countries.has(value) ? value : null;

/** For sources with a list for each year. One broken list never stops the others. */
export function readLists<Row>(
  texts: readonly string[],
  read: (rows: Row[]) => Reading,
): Reading {
  const problems: string[] = [];
  const rows = texts.flatMap((text, i) => {
    try {
      return listOf<Row>(text);
    } catch {
      problems.push(`list ${i + 1} is not a list`);
      return [];
    }
  });
  const reading = read(rows);
  return {
    events: reading.events,
    problems: [...problems, ...reading.problems],
    ...(problems.length > 0 && { partial: true }),
  };
}
