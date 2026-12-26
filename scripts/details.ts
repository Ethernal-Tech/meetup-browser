// What an organizer's page says about an event: a short description and a price. The pages are written
// by others, so none of this runs a regular expression that can take long on one, and nothing of
// HTML is published. See docs/sources.md.
import { addressOf, firstDay, nameOf } from "../src/lib/events/merge";
import { excerpt, quoted } from "../src/lib/events/new-event";
import type { Detail, MergedEvent } from "../src/lib/events/types";
import { plainText } from "../src/lib/sources/gather";
import type { PublicGet } from "./public-get";
import { refusedHost } from "./refused";
import { readPages, writePages } from "./write-events";

interface Offer {
  price: number;
  currency: string | null;
  /** The last day of the offer, `null` when none is stated */
  ends: string | null;
}
export interface PageFacts {
  head: string | null;
  events: {
    day: string | null;
    /** What the object calls itself */
    name: string | null;
    description: string | null;
    offers: Offer[] | null;
    aggregate: boolean;
  }[];
}
type EventFacts = PageFacts["events"][number];
/** By the address. `url` is where it led; `facts` is null when the page could not be read. */
export type Pages = Record<string, { url: string | null; facts: PageFacts | null; at: number; listed: number }>;
type Page = Pages[string];

/** A run has a time limit, and what is left over waits for the next one. */
const mostPages = 600;
const mostTime = 10 * 60_000;
const mostHosts = 8;
const day = 86_400_000;
const readAgain = 30 * day;
/** A page that could not be read is tried again after this. */
const retryAfter = 7 * day;
/** An event that is missing from a list may come back. */
const forgetAfter = 30 * day;
const mostObjects = 20;
const mostOffers = 50;
/** As long as a title can be. */
const longestName = 200;
const deepest = 6;
/** For the end of an offer that states one which cannot be read. */
const longOver = "0000-00-00";

/**
 * A description as it may be published, or nothing. Entities can spell a tag, and invisible
 * characters can hide one until they are gone, so tags are taken out after both.
 */
function cleaned(value: string): string | null {
  try {
    const short = excerpt(value);
    // No "<" stays that could begin a tag.
    return short && excerpt(short.replace(/<[^<>]*>/g, " ").replace(/<(?=[^\s\d=])/g, ""));
  } catch {
    return null;
  }
}

const described = (value: unknown) => (typeof value === "string" ? cleaned(plainText(value)) : null);

/**
 * The name of an object, to be held against a title, never to be shown. A long one is not cut to fit:
 * a part of it could be the title of another event.
 */
const namedBy = (value: string) => (value.length <= longestName ? excerpt(value) : null);

/** Elements whose content is not part of the page that a visitor gets. */
const opaque = new Set([
  "script",
  "style",
  "textarea",
  "title",
  "template",
  "noscript",
  "iframe",
  "xmp",
  "noembed",
  "noframes",
]);
const wanted = new Set(["type", "property", "name", "content", "charset", "http-equiv"]);

const isSpace = (char: string | undefined) =>
  char === " " || char === "\n" || char === "\t" || char === "\r" || char === "\f";
const endsName = (char: string | undefined) => isSpace(char) || char === "/" || char === ">";

/**
 * The elements of a page, in one pass over it. As a browser does, it takes nothing from a comment, a
 * script or a style, and a ">" inside quotes ends no tag. `text` is what an opaque element holds.
 */
function* elements(html: string) {
  let at = 0;
  for (;;) {
    const open = html.indexOf("<", at);
    if (open < 0) return;
    const next = html[open + 1] ?? "";
    if (next === "!" || next === "/" || next === "?") {
      const comment = html.startsWith("<!--", open);
      const end = html.indexOf(comment ? "-->" : ">", open + 2);
      if (end < 0) return;
      at = end + 1;
      continue;
    }
    if (!/[a-z]/i.test(next)) {
      at = open + 1;
      continue;
    }

    let i = open + 1;
    const skipSpace = () => {
      while (isSpace(html[i])) i += 1;
    };
    while (i < html.length && !endsName(html[i])) i += 1;
    const name = html.slice(open + 1, i).toLowerCase();
    const attributes = new Map<string, string>();
    for (;;) {
      while (isSpace(html[i]) || html[i] === "/") i += 1;
      // A tag that the page does not finish.
      if (i >= html.length) return;
      if (html[i] === ">") break;
      const from = i;
      // The first character belongs to the name, also "=".
      i += 1;
      while (i < html.length && !endsName(html[i]) && html[i] !== "=") i += 1;
      const key = html.slice(from, i).toLowerCase();
      skipSpace();
      let value = "";
      if (html[i] === "=") {
        i += 1;
        skipSpace();
        const quote = html[i];
        if (quote === '"' || quote === "'") {
          const end = html.indexOf(quote, i + 1);
          if (end < 0) return;
          value = html.slice(i + 1, end);
          i = end + 1;
        } else {
          const start = i;
          while (i < html.length && !isSpace(html[i]) && html[i] !== ">") i += 1;
          value = html.slice(start, i);
        }
      }
      if (wanted.has(key) && !attributes.has(key)) attributes.set(key, value);
    }
    at = i + 1;

    let text = "";
    if (opaque.has(name)) {
      let close = html.indexOf("</", at);
      while (
        close >= 0 &&
        !(html.slice(close + 2, close + 2 + name.length).toLowerCase() === name && endsName(html[close + 2 + name.length]))
      ) {
        close = html.indexOf("</", close + 2);
      }
      if (close < 0) return;
      text = html.slice(at, close);
      at = close;
    }
    yield { name, attributes, text };
  }
}

const typesOf = (object: object) =>
  [(object as Record<string, unknown>)["@type"]].flat().filter((type) => typeof type === "string");

/** A price, or `null` when it is not one that can be read for sure. A number has the limits of text. */
function readPrice(value: unknown): number | null {
  if (typeof value !== "number" && typeof value !== "string") return null;
  const text = String(value).trim();
  return /^\d{1,7}(\.\d{1,2})?$/.test(text) ? Number(text) : null;
}

const readCurrency = (value: unknown) => (typeof value === "string" && /^[A-Z]{3}$/.test(value) ? value : null);

const isDay = (value: unknown): value is string => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);

/** The earliest end that an offer states, or `null` when it states none. */
function endOf({ validThrough, priceValidUntil }: Record<string, unknown>): string | null {
  const ends = [validThrough, priceValidUntil]
    .filter((end) => end !== undefined && end !== null && end !== "")
    .map((end) => {
      const day = typeof end === "string" ? end.slice(0, 10) : null;
      return isDay(day) ? day : longOver;
    });
  return ends.sort()[0] ?? null;
}

/** The offers of an event. One that cannot be read makes all of them unreadable. */
function offersOf(value: unknown): Pick<EventFacts, "offers" | "aggregate"> {
  const unreadable = { offers: null, aggregate: false };
  if (value === undefined) return unreadable;
  const offers = new Map<string, Offer>();
  let aggregate = false;
  for (const one of [value].flat() as unknown[]) {
    if (typeof one !== "object" || one === null) return unreadable;
    const { price, lowPrice, highPrice, priceCurrency } = one as Record<string, unknown>;
    const range =
      lowPrice !== undefined || highPrice !== undefined || typesOf(one).some((type) => type.endsWith("AggregateOffer"));
    const written = range ? [lowPrice, highPrice].filter((end) => end !== undefined) : [price];
    const prices = written.map(readPrice).filter((read) => read !== null);
    if (prices.length < written.length) return unreadable;
    if (range) {
      // With one end only, that one tells something only when it is above 0.
      if (prices.length < 2 && !(prices[0]! > 0)) return unreadable;
      aggregate = true;
    }
    const currency = readCurrency(priceCurrency);
    const ends = endOf(one as Record<string, unknown>);
    for (const read of prices) offers.set(`${read} ${currency} ${ends}`, { price: read, currency, ends });
    if (offers.size > mostOffers) return unreadable;
  }
  // An empty list says nothing, and must not pass for "all offers are 0".
  return offers.size > 0 ? { offers: [...offers.values()], aggregate } : unreadable;
}

/** Adds the events of structured data, each once. */
function eventsIn(value: unknown, depth: number, into: Map<string, EventFacts>): void {
  if (depth > deepest || typeof value !== "object" || value === null) return;
  if (Array.isArray(value)) {
    for (const one of value) eventsIn(one, depth + 1, into);
    return;
  }
  const object = value as Record<string, unknown>;
  if (typesOf(object).some((type) => type.endsWith("Event"))) {
    const { startDate, name, description, offers } = object;
    const facts = {
      day: typeof startDate === "string" ? startDate.slice(0, 10) : null,
      name: typeof name === "string" ? namedBy(plainText(name)) : null,
      description: described(description),
      ...offersOf(offers),
    };
    into.set(JSON.stringify(facts), facts);
  }
  eventsIn(object["@graph"], depth + 1, into);
}

/**
 * The first of them. A day that one of those left out has too is not the day of one object, so it is
 * taken from the one that is kept.
 */
function atMost(all: EventFacts[]): EventFacts[] {
  const others = new Set(all.slice(mostObjects).map((one) => one.day));
  return all.slice(0, mostObjects).map((one) => (others.has(one.day) ? { ...one, day: null } : one));
}

/** Whether a `meta` tag for robots asks that nothing of the page be quoted. */
function forbidsSnippets(content: string): boolean {
  return content
    .toLowerCase()
    .split(",")
    .flatMap((part) =>
      part
        .split(":")
        .map((side) => side.trim())
        .join(":")
        .split(/\s+/),
    )
    .some(
      (rule) =>
        rule === "nosnippet" ||
        rule === "none" ||
        (rule.startsWith("max-snippet:") && Number(rule.slice("max-snippet:".length)) === 0),
    );
}

export function factsOf(html: string): PageFacts {
  /** Then no description of the page is taken. */
  let unquoted = false;
  /** For previews of links, which is what we show. */
  let preview: string | null = null;
  let plain: string | null = null;
  const events = new Map<string, EventFacts>();
  for (const { name, attributes, text } of elements(html)) {
    if (name === "meta") {
      const content = attributes.get("content");
      const keys = [attributes.get("property"), attributes.get("name")].map((key) => key?.toLowerCase());
      if (content === undefined) continue;
      if (attributes.get("name")?.toLowerCase() === "robots") unquoted ||= forbidsSnippets(content);
      if (keys.includes("og:description")) preview ??= described(content);
      else if (keys.includes("description")) plain ??= described(content);
    } else if (name === "script") {
      const [type = ""] = plainText(attributes.get("type") ?? "").split(";");
      if (type.trim().toLowerCase() !== "application/ld+json") continue;
      try {
        eventsIn(JSON.parse(text), 0, events);
      } catch {
        // Data that is broken is none.
      }
    }
  }
  const found = atMost([...events.values()]);
  if (!unquoted) return { head: preview ?? plain, events: found };
  return { head: null, events: found.map((one) => ({ ...one, description: null })) };
}

const charsetIn = (value: string) => /charset\s*=\s*["']?([^\s;"']+)/i.exec(value)?.[1];

/** The charset that a `meta` tag in the first 1024 bytes names. */
function charsetOfPage(body: Buffer): string | undefined {
  for (const { name, attributes } of elements(body.toString("latin1", 0, 1024))) {
    if (name !== "meta") continue;
    const pragma = attributes.get("http-equiv")?.toLowerCase() === "content-type";
    const found = attributes.get("charset") ?? (pragma ? charsetIn(attributes.get("content") ?? "") : undefined);
    // A page whose tag can be read byte by byte is not in UTF-16.
    if (found) return /^utf-16/i.test(found) ? "utf-8" : found;
  }
}

function decoderFor(charset: string | undefined): TextDecoder | null {
  if (!charset) return null;
  try {
    return new TextDecoder(charset);
  } catch {
    return null;
  }
}

/** Node 22 reads the bytes 80 to 9F of Windows-1252 as control characters, which would be dropped. */
const windows1252 =
  "\u20ac\u0081\u201a\u0192\u201e\u2026\u2020\u2021\u02c6\u2030\u0160\u2039\u0152\u008d\u017d\u008f" +
  "\u0090\u2018\u2019\u201c\u201d\u2022\u2013\u2014\u02dc\u2122\u0161\u203a\u0153\u009d\u017e\u0178";

/** The facts of an answer. One that is not HTML has none. */
function factsOfAnswer(body: Buffer, type: string): PageFacts {
  const [kind = ""] = type.split(";");
  if (!["text/html", "application/xhtml+xml"].includes(kind.trim().toLowerCase())) return { head: null, events: [] };
  const decoder = decoderFor(charsetIn(type)) ?? decoderFor(charsetOfPage(body)) ?? new TextDecoder();
  const text = decoder.decode(body);
  if (decoder.encoding !== "windows-1252") return factsOf(text);
  return factsOf(text.replace(/[\u0080-\u009f]/g, (char) => windows1252[char.charCodeAt(0) - 0x80]!));
}

/** Only what all offers agree on. `today` is the day of publishing. */
function priceOf({ offers, aggregate }: EventFacts, today: string): Detail["price"] {
  const [one] = offers ?? [];
  if (!offers || !one) return undefined;
  // An early ticket says nothing about what one pays now. On its last day it can have ended.
  const ended = offers.some(({ ends }) => ends !== null && ends <= today);
  if (offers.every(({ price }) => price === 0)) return aggregate || ended ? undefined : { kind: "free" };
  if (!offers.every(({ price }) => price > 0)) return undefined;
  const exact =
    !aggregate && !ended && offers.every(({ price, currency }) => price === one.price && currency === one.currency);
  return exact && one.currency ? { kind: "paid", amount: one.price, currency: one.currency } : { kind: "paid" };
}

/**
 * A name as events are told apart: `nameOf`, which drops the year and every sign, with the `+` and
 * `#` that end a word, for C++ and C# are not C. Empty without a letter or a digit.
 */
function keyOf(title: string): string {
  const name = nameOf(title);
  return name && name + (title.match(/(?<=\p{L})[+#]+(?!\p{L})/gu)?.join("") ?? "");
}

/** As `keyOf`, but a title without a letter or a digit stays whole. */
const titleOf = (title: string) => keyOf(title) || title;

/**
 * `shared` says whether an event with another title has the address, and has it on the same day. An
 * object of the structured data is of the event when it is the only one of its day and has its name.
 */
export function detailOf(
  event: MergedEvent,
  facts: PageFacts,
  shared: { address: boolean; day: boolean },
  now: number = Date.now(),
): Detail | null {
  const ofTheDay = shared.day ? [] : facts.events.filter((one) => one.day === firstDay(event));
  const [only] = ofTheDay;
  const name = keyOf(event.title);
  const own = ofTheDay.length === 1 && name !== "" && keyOf(only!.name ?? "") === name ? only : undefined;
  const description = event.description === null ? (own?.description ?? (shared.address ? null : facts.head)) : null;
  const price = own && priceOf(own, new Date(now).toISOString().slice(0, 10));
  if (!description && !price) return null;
  return { ...(description && { description }), ...(price && { price }) };
}

/** Whether what a page said may be shown. A site can be refused after its page was read. */
function mayShow(address: string): boolean {
  const host = URL.parse(address)?.hostname;
  return host !== undefined && !refusedHost(host);
}

/** The address of the page of an event, or `null` when it is not asked for. */
function addressToRead(address: string): string | null {
  const url = URL.parse(address);
  if (url?.protocol !== "https:" || url.username || url.password || url.port || !mayShow(url.href)) return null;
  // The same page, whatever place on it is meant.
  url.hash = "";
  return url.href;
}

const isText = (value: unknown): value is string | null => value === null || typeof value === "string";

function rememberedOffers(offers: unknown[]): Offer[] | null {
  if (offers.length > mostOffers) return null;
  const read: Offer[] = [];
  for (const offer of offers) {
    const { price, currency, ends } = (offer ?? {}) as Partial<Offer>;
    const known = readPrice(price);
    if (known === null || (ends !== null && !isDay(ends))) return null;
    read.push({ price: known, currency: readCurrency(currency), ends });
  }
  return read;
}

function rememberedFacts(value: unknown): PageFacts | null {
  const { head, events } = (value ?? {}) as Partial<PageFacts>;
  if (!isText(head) || !Array.isArray(events) || events.length > mostObjects) return null;
  const read: EventFacts[] = [];
  for (const event of events as unknown[]) {
    const { day, name, description, offers, aggregate } = (event ?? {}) as Partial<EventFacts>;
    if (!isText(day) || !isText(name) || !isText(description) || typeof aggregate !== "boolean") return null;
    if (offers !== null && !Array.isArray(offers)) return null;
    read.push({
      day,
      name: name === null ? null : namedBy(name),
      description: description === null ? null : cleaned(description),
      offers: offers && rememberedOffers(offers),
      aggregate,
    });
  }
  return { head: head === null ? null : cleaned(head), events: read };
}

/** An entry of the cache, checked again, or `null`. The cache could have been changed. */
function remembered(value: unknown, now: number): Page | null {
  const { url, facts, at, listed } = (value ?? {}) as Partial<Page>;
  // A time still to come would never grow old.
  if (typeof at !== "number" || typeof listed !== "number" || at > now || listed > now) return null;
  if (url !== null && (typeof url !== "string" || !mayShow(url))) return null;
  if (facts === null) return { url: null, facts: null, at, listed };
  const read = url === null ? null : rememberedFacts(facts);
  return read && { url, facts: read, at, listed };
}

/**
 * Asks for the pages that are due, one of a host at a time, and puts what they say into `pages`, until
 * all are read or the time of the run is over. Gives the problems.
 */
function ask(
  due: Map<string, string[]>,
  pages: Pages,
  get: PublicGet,
  now: () => number,
  started: number,
): Promise<string[]> {
  const total = [...due.values()].reduce((sum, queue) => sum + queue.length, 0);
  return new Promise((resolve) => {
    const busy = new Set<string>();
    let asked = 0;
    let answered = 0;
    let failed = 0;
    let example: unknown;
    let over = false;
    const late = () => now() - started >= mostTime;

    const finish = () => {
      if (over) return;
      over = true;
      clearInterval(watch);
      const problems: string[] = [];
      if (failed > 0) problems.push(`details: ${failed} pages cannot be read, such as ${quoted(example)}`);
      if (answered < total) problems.push(`details: ${total - answered} pages wait for the next run`);
      resolve(problems);
    };

    const readOne = async (host: string, address: string) => {
      let page: Pick<Page, "url" | "facts">;
      let message: unknown;
      try {
        const { url, type, body } = await get(address);
        // It can lead where the address alone would not be asked for.
        if (!mayShow(url)) throw new Error("a page leads to a site that is not read");
        page = { url, facts: factsOfAnswer(body, type) };
      } catch (error) {
        page = { url: null, facts: null };
        // Only this: the cause holds what the other side sent.
        message = (error as Error | undefined)?.message;
      }
      // What comes after the run is over is not remembered.
      if (over) return;
      answered += 1;
      if (!page.facts) {
        failed += 1;
        example ??= message;
      }
      pages[address] = { ...page, at: now(), listed: started };
      busy.delete(host);
      startMore();
    };

    const startMore = () => {
      for (const [host, queue] of due) {
        if (busy.size === mostHosts || asked === mostPages || late()) break;
        if (busy.has(host)) continue;
        const address = queue.shift()!;
        if (queue.length === 0) due.delete(host);
        busy.add(host);
        asked += 1;
        void readOne(host, address);
      }
      if (busy.size === 0 || late()) finish();
    };

    // A call can take long and cannot be called off, so the clock is watched apart from the calls.
    const watch = setInterval(() => {
      if (late()) finish();
    }, 1_000);
    startMore();
  });
}

/** One page, however its address is written: without "www.", tracking and the place on it. */
const samePage = (address: string) => addressOf(address).split("#")[0]!;

type Listed = { event: MergedEvent; address: string | null };

/**
 * The details of the events to come that have an address with something to say. Those that are over
 * count only as others of an address: what a page says may still be about one of them.
 */
function detailsOf(listed: Listed[], past: Listed[], pages: Pages, now: number): Record<string, Detail> {
  const atAddress = new Map<string, Set<string>>();
  const onDay = new Map<string, Set<string>>();
  const add = (titles: Map<string, Set<string>>, key: string, title: string) =>
    titles.set(key, (titles.get(key) ?? new Set()).add(title));
  const keysOf = ({ event, address }: Listed) => {
    const page = address === null ? undefined : pages[address];
    // Also where it led: two addresses can lead to one page.
    const keys = [samePage(event.url), ...(page?.url ? [samePage(page.url)] : [])];
    for (const key of keys) {
      add(atAddress, key, titleOf(event.title));
      add(onDay, `${key} ${firstDay(event)}`, titleOf(event.title));
    }
    return { event, page, keys };
  };
  past.forEach(keysOf);

  const details: Record<string, Detail> = {};
  for (const { event, page, keys } of listed.map(keysOf)) {
    if (!page?.facts) continue;
    const shared = {
      address: keys.some((key) => atAddress.get(key)!.size > 1),
      day: keys.some((key) => onDay.get(`${key} ${firstDay(event)}`)!.size > 1),
    };
    const detail = detailOf(event, page.facts, shared, now);
    if (detail) details[event.id] = detail;
  }
  return details;
}

/** The events that have an entry in `details`, marked as the page looks for them. */
export const withDetails = (events: MergedEvent[], details: Record<string, Detail>): MergedEvent[] =>
  events.map((event) => (Object.hasOwn(details, event.id) ? { ...event, details: true } : event));

/**
 * Reads the pages of events to come that are due. The pages of `past` events are not asked for. It can
 * return before the last calls of `get` do, so a caller that is done must end the process.
 */
export async function readDetails(
  events: MergedEvent[],
  before: Pages,
  get: PublicGet,
  now: () => number = Date.now,
  past: MergedEvent[] = [],
): Promise<{ details: Record<string, Detail>; pages: Pages; problems: string[] }> {
  const started = now();
  const withAddress = (event: MergedEvent) => ({ event, address: addressToRead(event.url) });
  const listed = events.map(withAddress);
  const over = past.map(withAddress);
  const addresses = new Set(listed.map(({ address }) => address).filter((address) => address !== null));
  // Where the page of an event that is over led is still of use.
  const stillListed = new Set([...addresses, ...over.map(({ address }) => address)]);

  const pages: Pages = {};
  for (const [address, value] of Object.entries(before)) {
    const page = mayShow(address) ? remembered(value, started) : null;
    if (!page) continue;
    if (stillListed.has(address)) page.listed = started;
    if (started - page.listed < forgetAfter) pages[address] = page;
  }

  /** By the host, in the order of the events. */
  const due = new Map<string, string[]>();
  for (const address of addresses) {
    const page = pages[address];
    if (page && started - page.at < (page.facts ? readAgain : retryAfter)) continue;
    const { hostname } = new URL(address);
    const queue = due.get(hostname);
    if (queue) queue.push(address);
    else due.set(hostname, [address]);
  }

  const problems = await ask(due, pages, get, now, started);
  return { details: detailsOf(listed, over, pages, now()), pages, problems };
}

/** `readDetails` with the cache of the job. Whatever goes wrong, the events are still published. */
export async function detailsOrNone(
  events: MergedEvent[],
  cacheFile: string,
  get: PublicGet,
  past: MergedEvent[],
  now: () => number = Date.now,
): Promise<{ details: Record<string, Detail>; problems: string[] }> {
  try {
    const { details, pages, problems } = await readDetails(events, await readPages(cacheFile), get, now, past);
    // At once: the pages took minutes to read, and what follows can still fail.
    await writePages(cacheFile, pages);
    return { details, problems };
  } catch (error) {
    return { details: {}, problems: [`details: none, because ${quoted((error as Error | undefined)?.message)}`] };
  }
}
