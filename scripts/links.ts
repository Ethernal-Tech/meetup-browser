// A page of dev.events shows the site of the event in a frame. meetup.com and others refuse that, and
// the visitor gets "preview is not available" and a "Visit" link. So the list links where that leads.
import type { ListedEvent } from "../src/lib/events/types";
import { plainText, providerOf } from "../src/lib/sources/gather";
import type { Get } from "./get";

/** The sites that refuse the frame and have nearly all of these events. */
const allowed = new Set(["meetup.com", "www.meetup.com", "voxel51.com"]);
const longest = 500;
/** A first run has some 400 pages to read, one a second. */
const mostPages = 600;
/** After so many failures in a row the site does not want to be asked now. */
const mostFailures = 20;

const isEventPage = (address: string) => {
  const url = URL.parse(address);
  return url?.protocol === "https:" && url.host === "dev.events" && url.pathname.startsWith("/conferences/");
};

/** The address if a visitor may be sent there. What a page says is not to be trusted. */
function direct(address: string): string | null {
  const url = address.length <= longest ? URL.parse(address) : null;
  if (url?.protocol !== "https:" || url.username || url.password || url.port) return null;
  return allowed.has(url.hostname) ? url.href : null;
}

/** Without a regular expression over the page, because one can take minutes on a hostile one. */
function visitOf(page: string): string | null {
  for (const part of page.split("<a").slice(1)) {
    const end = part.indexOf(">");
    const close = part.indexOf("</a>", end);
    if (end < 0 || close < 0 || part.slice(end + 1, close).trim() !== "Visit") continue;
    const start = part.indexOf('href="');
    if (start < 0 || start > end) return null;
    const from = start + 'href="'.length;
    return direct(plainText(part.slice(from, part.indexOf('"', from))));
  }
  return null;
}

/**
 * Gives each event of dev.events the address of the page that holds it. A page is read until one is
 * found; after that the one of the last run is taken. An event without one keeps its link.
 */
export async function directLinks(
  events: readonly ListedEvent[],
  before: readonly ListedEvent[],
  get: Get,
): Promise<{ events: ListedEvent[]; problems: string[] }> {
  const known = new Map(before.map((event) => [event.id, direct(event.url)]));
  const linked = (event: ListedEvent, url: string) => ({ ...event, url, provider: providerOf(url) });
  let asked = 0;
  let waiting = 0;
  let failed = 0;
  let inARow = 0;
  const result: ListedEvent[] = [];

  // One after another, which also keeps the pause between two of them.
  for (const event of events) {
    let url = known.get(event.id) ?? null;
    if (!url && isEventPage(event.url) && inARow < mostFailures) {
      if (asked === mostPages) waiting += 1;
      else {
        asked += 1;
        try {
          url = visitOf(String(await get(event.url)));
          inARow = 0;
        } catch {
          failed += 1;
          inARow += 1;
        }
      }
    }
    result.push(url ? linked(event, url) : event);
  }

  const problems =
    inARow === mostFailures
      ? [`dev-events: ${failed} event pages cannot be read, so no more were asked for`]
      : failed > 0
        ? [`dev-events: ${failed} event pages cannot be read`]
        : [];
  if (waiting > 0) problems.push(`dev-events: ${waiting} event pages wait for the next run`);
  return { events: result, problems };
}
