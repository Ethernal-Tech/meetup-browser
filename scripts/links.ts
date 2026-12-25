// A page of dev.events shows the site of the event in a frame. meetup.com and others refuse that, and
// the visitor gets "preview is not available" and a "Visit" link. So the list links where that leads.
import { readFile } from "node:fs/promises";
import type { ListedEvent } from "../src/lib/events/types";
import { plainText, providerOf } from "../src/lib/sources/gather";
import type { Get } from "./get";

/**
 * What is remembered of the page of an event: where it leads, and when the event was last listed, or
 * that it led nowhere, and when it was read.
 */
export type Links = Record<string, { url: string | null; at: number }>;

/** The sites that refuse the frame and have nearly all of these events. */
const allowed = new Set(["meetup.com", "www.meetup.com", "voxel51.com"]);
const longest = 500;
/** A first run has some 400 pages to read, one a second. */
const mostPages = 600;
/** The job that reads has half an hour for all it does; what is left over waits for the next run. */
const mostTime = 10 * 60_000;
/** After so many failures in a row the site does not want to be asked now. */
const mostFailures = 20;
/** When this many pages give no address at all, the pages have changed. */
const telling = 20;
const day = 86_400_000;
/** A page that led nowhere is read again after this. */
const retryAfter = 7 * day;
/** An event that is missing from a list may come back. */
const forgetAfter = 30 * day;

const isEventPage = (address: string) => {
  const url = URL.parse(address);
  return url?.protocol === "https:" && url.host === "dev.events" && url.pathname.startsWith("/conferences/");
};

/** The address if a visitor may be sent there. What a page says is not to be trusted. */
function direct(address: string): string | null {
  const url = URL.parse(address);
  if (url?.protocol !== "https:" || url.username || url.password || url.port) return null;
  // Measured as it is published, which can be several times what the page wrote.
  return allowed.has(url.hostname) && url.href.length <= longest ? url.href : null;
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

const isEntry = (value: unknown): value is Links[string] => {
  const { url, at } = (value ?? {}) as Partial<Links[string]>;
  return (url === null || typeof url === "string") && typeof at === "number";
};

/** The file is a cache, which could be missing or changed. Addresses are checked again when used. */
export async function readLinks(file: string): Promise<Links> {
  try {
    const read: unknown = JSON.parse(await readFile(file, "utf8"));
    if (typeof read !== "object" || read === null || Array.isArray(read)) return {};
    return Object.fromEntries(Object.entries(read).filter(([, entry]) => isEntry(entry))) as Links;
  } catch {
    return {};
  }
}

/**
 * Gives each event of dev.events the address of the page that holds it. A page is read until one is
 * found, and after that the remembered one is taken. An event without one keeps its link.
 */
export async function directLinks(
  events: readonly ListedEvent[],
  before: Links,
  get: Get,
  now: () => number = Date.now,
): Promise<{ events: ListedEvent[]; links: Links; problems: string[] }> {
  const started = now();
  // A time still to come would never grow old.
  const remembered = Object.fromEntries(Object.entries(before).filter(([, { at }]) => at <= started));
  const links: Links = Object.fromEntries(
    Object.entries(remembered).filter(([, { at }]) => started - at < forgetAfter),
  );
  /** Read in this run without an address. */
  const nowhere: string[] = [];
  let asked = 0;
  let found = 0;
  let waiting = 0;
  let failed = 0;
  let inARow = 0;
  const result: ListedEvent[] = [];

  // One after another, which also keeps the pause between two of them.
  for (const event of events) {
    const entry = remembered[event.id];
    let url = entry?.url ? direct(entry.url) : null;
    const recent = entry?.url === null && started - entry.at < retryAfter;
    if (url) links[event.id] = { url, at: started };
    else if (recent) links[event.id] = entry;
    else if (isEventPage(event.url) && inARow < mostFailures) {
      if (asked === mostPages || now() - started >= mostTime) waiting += 1;
      else {
        asked += 1;
        try {
          url = visitOf(String(await get(event.url)));
          inARow = 0;
          if (url) found += 1;
          // A page that is read again after a week says nothing new about their form.
          else if (!entry) nowhere.push(event.id);
        } catch {
          failed += 1;
          inARow += 1;
        }
        links[event.id] = { url, at: now() };
      }
    }
    result.push(url ? { ...event, url, provider: providerOf(url) } : event);
  }

  const problems: string[] = [];
  if (inARow === mostFailures) {
    problems.push(`dev-events: ${failed} event pages cannot be read, so no more were asked for`);
  } else if (failed > 0) problems.push(`dev-events: ${failed} event pages cannot be read`);
  if (found === 0 && nowhere.length >= telling) {
    for (const id of nowhere) delete links[id];
    problems.push(`dev-events: none of ${nowhere.length} event pages gave an address`);
  }
  if (waiting > 0) problems.push(`dev-events: ${waiting} event pages wait for the next run`);
  return { events: result, links, problems };
}
