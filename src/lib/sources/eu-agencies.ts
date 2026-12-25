// The events of agencies of the European Commission. A feed names them, and the page of each has the
// day and the place. The pages are taken apart at fixed marks, so that no text can make it slow.
import { gather, plainText, type Reading, type Warn } from "./gather";
import { countryCode } from "./country-names";

export interface FeedItem {
  title: string;
  link: string;
  summary: string;
}

/** What stands between the first `from` after `at` and the next `to`, or `null`. */
function between(text: string, from: string, to: string, at = 0): string | null {
  const start = text.indexOf(from, at);
  if (start < 0) return null;
  const end = text.indexOf(to, start + from.length);
  return end < 0 ? null : text.slice(start + from.length, end);
}

/**
 * The first `most` items of a feed. A title or a link is written with entities, a summary is HTML
 * written so.
 */
export function feedItems(rss: string, most = 100): FeedItem[] {
  return rss
    .split("<item>", most + 1)
    .slice(1)
    .filter((part) => part.includes("</item>"))
    .map((part) => {
      const field = (name: string) =>
        (between(part, `<${name}>`, `</${name}>`) ?? "").slice(0, 10_000).trim();
      return {
        title: plainText(field("title")).trim(),
        link: plainText(field("link")).trim(),
        summary: plainText(plainText(field("description"))).replace(/\s+/g, " ").trim(),
      };
    });
}

/** The text of what "Practical information" says about `term`, such as "When". */
function practical(page: string, term: string): string | null {
  const from = page.indexOf("Practical information");
  if (from < 0) return null;
  const at = page.indexOf(`>${term}</dt>`, from);
  const open = at < 0 ? -1 : page.indexOf("<dd", at);
  const close = open < 0 ? -1 : page.indexOf(">", open);
  const end = close < 0 ? -1 : page.indexOf("</dd>", close);
  return end < 0 ? null : page.slice(close + 1, Math.min(end, close + 2_000));
}

/** "22 February 2027 – 24 February 2027 | Vilnius, Lithuania", which one site has in its header. */
function headerLine(page: string): [string, string] | null {
  const banner = between(page, 'ecl-banner__description-text">', "</p>")?.slice(0, 2_000);
  const line = banner?.split(/<[^<>]*>/).find((part) => part.includes("|"));
  if (!line) return null;
  const [range = "", place = ""] = plainText(line).split("|");
  return [range, place];
}

const months = "January February March April May June July August September October November December".split(
  " ",
);
const day = "(?:[A-Z][a-z]+day )?(\\d{1,2}) ([A-Z][a-z]+) (20\\d\\d)(?:, \\d\\d:\\d\\d)?";
/** A day, or a range of hours or of days, with a time zone or without. */
const when = new RegExp(`^${day}(?: ?[-–] ?(?:\\d\\d:\\d\\d|${day}))?(?: \\([^()]{1,10}\\))?$`);

/** The first and the last day, or `null` for another form. */
function daysOf(written: string): [string, string | null] | null {
  const flat = written.replace(/\s+/g, " ").trim();
  if (flat.length > 120) return null;
  const found = when.exec(flat);
  if (!found) return null;
  const iso = (number: string, month: string, year: string) => {
    const at = months.indexOf(month) + 1;
    return at ? `${year}-${String(at).padStart(2, "0")}-${number.padStart(2, "0")}` : null;
  };
  const [, first, month, year, last, lastMonth, lastYear] = found;
  const start = iso(first!, month!, year!);
  const end = last ? iso(last, lastMonth!, lastYear!) : null;
  return !start || (last && !end) ? null : [start, end];
}

/** A part of an address without its post code and the code of its state, or "". */
function townIn(part: string): string {
  const words = part
    .split(" ")
    .filter((word) => !/\d/.test(word) && !/^[A-Z]{2}$/.test(word))
    .join(" ")
    .replace(/-[A-Z]{2}$/, "")
    .split(" ");
  // "Barcelona Barcelona" stands in one of them.
  const half = words.slice(0, words.length / 2).join(" ");
  return half === words.slice(words.length / 2).join(" ") ? half : words.join(" ");
}

/** The city and the country at the end of an address, when the country is one that we know. */
function placeIn(address: string, warn: Warn) {
  const parts = address
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  const country = countryCode(parts.at(-1) ?? "");
  if (!country) {
    if (parts.length > 0) warn("unknown country", parts.at(-1)!);
    return { city: null, country: null };
  }
  const city = parts.slice(0, -1).map(townIn).findLast(Boolean) ?? null;
  return { city, country };
}

/** The address is the last block of "Where", after the name of the venue. */
function addressIn(where: string) {
  const blocks = where
    .split(/<\/?div[^<>]*>/)
    .map((block) => plainText(block).replace(/\s+/g, " ").trim())
    .filter(Boolean);
  return blocks.at(-1) ?? "";
}

function read(item: FeedItem & { page: string }) {
  if (URL.parse(item.link)?.hostname === "energy-poverty.ec.europa.eu") {
    const [range, address] = headerLine(item.page) ?? ["", ""];
    return { written: range, address };
  }
  const where = practical(item.page, "Where");
  return {
    written: plainText(practical(item.page, "When") ?? ""),
    address: where === null ? "" : addressIn(where),
  };
}

export function readEuAgencies(items: readonly (FeedItem & { page: string })[]): Reading {
  // A wrong row is named by `name`.
  const rows = items.map((item) => ({ ...item, name: item.title }));
  return gather(rows, (item, warn) => {
    const { written, address } = read(item);
    const days = daysOf(written);
    if (!days) {
      // Never the day of publication, nor a day in running text, where deadlines stand too.
      warn("no sure day:", written);
      return null;
    }
    const online = /^online(?: only)?$/i.test(address);
    const place = online ? { city: null, country: null } : placeIn(address, warn);
    return {
      key: item.link,
      sourceId: "eu-agencies",
      kind: "conference",
      title: item.title,
      description: item.summary,
      startsAt: days[0],
      endsAt: days[1],
      ...place,
      format: online ? "online" : place.city || place.country ? "in-person" : "unknown",
      url: item.link,
    };
  });
}
