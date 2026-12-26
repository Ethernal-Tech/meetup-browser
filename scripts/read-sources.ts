// Reads every source at its real address, and our own list from the repository.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { quoted } from "../src/lib/events/new-event";
import { sourceIds, type SourceId } from "../src/lib/sources/catalog";
import { readCcfddl } from "../src/lib/sources/ccfddl";
import { readConfsTech } from "../src/lib/sources/confs-tech";
import { readDevEvents } from "../src/lib/sources/dev-events";
import { readDatabio } from "../src/lib/sources/databio";
import { readDevelopersEvents } from "../src/lib/sources/developers-events";
import { readEthereum } from "../src/lib/sources/ethereum";
import { feedItems, readEuAgencies, type FeedItem } from "../src/lib/sources/eu-agencies";
import type { Reading } from "../src/lib/sources/gather";
import { readLinuxFoundation } from "../src/lib/sources/linux-foundation";
import { readLocal } from "../src/lib/sources/local";
import { readOwasp } from "../src/lib/sources/owasp";
import { readRobotics } from "../src/lib/sources/robotics";
import { filesOfTar } from "../src/lib/sources/tar";
import { politeGet, type Get } from "./get";

/** Serbia and its neighbours. Each page also has the online meetups. */
const near = ["RS", "BA", "HR", "ME", "MK", "SI", "AL", "BG", "RO", "HU"];

/** For a source with a list for each year. The one of a year that is not published yet is not found. */
async function yearly(
  get: Get,
  now: Date,
  address: (year: number) => string,
  read: (texts: string[]) => Reading,
): Promise<Reading> {
  const years = [now.getUTCFullYear(), now.getUTCFullYear() + 1];
  const answers = await Promise.allSettled(years.map((year) => get(address(year))));
  const texts = answers.flatMap((answer) => (answer.status === "fulfilled" ? [String(answer.value)] : []));
  if (texts.length === 0) throw (answers[0] as PromiseRejectedResult).reason;
  const failed = years.filter((_, i) => {
    const answer = answers[i]!;
    return answer.status === "rejected" && !String(answer.reason?.message).startsWith("HTTP 404 ");
  });
  const reading = read(texts);
  return {
    events: reading.events,
    problems: [...failed.map((year) => `the list of ${year} cannot be read`), ...reading.problems],
    partial: failed.length > 0 || reading.partial === true,
  };
}

const euFeeds = [
  "https://cinea.ec.europa.eu/node/4/rss_en",
  "https://eic.ec.europa.eu/node/4/rss_en",
  "https://energy.ec.europa.eu/node/4/rss_en",
  "https://www.clean-hydrogen.europa.eu/node/4/rss_en",
];
/** Of one feed. Each event is a page to read. */
const mostItems = 30;
/** Their feeds and pages are far smaller, and all pages of a refresh are kept at once. */
const small = { largest: 1_000_000 };
/** For all pages. A link may lead to a page that sends a byte now and then, and others wait for this. */
const longestReading = 5 * 60_000;

/** A feed is text of others, so only a page of the Union is asked for. */
function pageOfTheUnion(link: string): string | null {
  const url = URL.parse(link);
  return url?.protocol === "https:" && url.hostname.endsWith(".europa.eu") && !url.username && !url.password
    ? url.href
    : null;
}

async function readEu(get: Get): Promise<Reading> {
  const problems: string[] = [];
  let partial = false;
  /** Something was not read, so what is missing may well still be there. */
  const missed = (problem: string) => {
    problems.push(problem);
    partial = true;
  };
  const feeds = await Promise.allSettled(euFeeds.map((address) => get(address, small)));
  const items = feeds.flatMap((feed, i) => {
    const host = new URL(euFeeds[i]!).hostname;
    if (feed.status === "rejected") {
      missed(`the feed of ${host} cannot be read`);
      return [];
    }
    const listed = feedItems(String(feed.value), mostItems + 1);
    // Such as a page that says the site is away.
    if (listed.length === 0) missed(`the feed of ${host} names no event`);
    if (listed.length > mostItems) missed(`the feed of ${host} has more than ${mostItems} events`);
    return listed.slice(0, mostItems).flatMap((item): FeedItem[] => {
      const link = pageOfTheUnion(item.link);
      if (link) return [{ ...item, link }];
      problems.push(`a link that is not followed: ${quoted(item.link)}`);
      return [];
    });
  });

  // Each page once, and those of one site in turn.
  const sites = new Map<string, Map<string, FeedItem>>();
  for (const item of items) {
    const { hostname } = new URL(item.link);
    sites.set(hostname, (sites.get(hostname) ?? new Map()).set(item.link, item));
  }
  const until = Date.now() + longestReading;
  const read = new Map<string, string>();
  await Promise.all(
    [...sites].map(async ([host, pages]) => {
      let left = pages.size;
      for (const item of pages.values()) {
        if (Date.now() >= until) break;
        left -= 1;
        try {
          read.set(item.link, String(await get(item.link, small)));
        } catch {
          missed(`a page cannot be read: ${quoted(item.link)}`);
        }
      }
      if (left > 0) missed(`${left} pages of ${host} were not read in time`);
    }),
  );
  // In the order of the feeds, not in the one in which the sites answered: of two events with the same
  // title and day, the first one is the one that is merged.
  const found = [...sites.values()].flatMap((pages) =>
    [...pages.values()].flatMap((item) => {
      const page = read.get(item.link);
      return page === undefined ? [] : [{ ...item, page }];
    }),
  );
  const reading = readEuAgencies(found);
  return { events: reading.events, problems: [...problems, ...reading.problems], partial };
}

const ourList = path.join(import.meta.dirname, "../data/local-events.json");

const readers: Record<SourceId, (get: Get, now: Date, list: string) => Promise<Reading>> = {
  local: async (_get, _now, list) => readLocal(await readFile(list, "utf8")),
  "linux-foundation": async (get) =>
    readLinuxFoundation(String(await get("https://events.linuxfoundation.org/wp-json/lfevents/v1/events"))),
  owasp: async (get) =>
    readOwasp(
      String(await get("https://raw.githubusercontent.com/OWASP/owasp.github.io/main/_data/events.yml")),
    ),
  "confs-tech": async (get, now) => {
    const year = now.getUTCFullYear();
    const folders = [year - 1, year, year + 1, year + 2].map((one) => `conferences/${one}/`);
    const packed = await get(
      "https://codeload.github.com/tech-conferences/conference-data/tar.gz/refs/heads/main",
    );
    const files = filesOfTar(
      packed,
      (path) => path.endsWith(".json") && folders.some((folder) => path.startsWith(folder)),
    );
    if (files.size === 0) throw new Error("no files of these years");
    return readConfsTech(files);
  },
  "developers-events": async (get) =>
    readDevelopersEvents(String(await get("https://developers.events/all-events.json"))),
  "dev-events": async (get) => {
    const pages = await Promise.allSettled(
      near.map((code) => get(`https://dev.events/meetups/EU/${code}`)),
    );
    const texts = pages.map((page) => (page.status === "fulfilled" ? String(page.value) : ""));
    const { events, problems } = readDevEvents(texts);
    const missing = near.filter((_, i) => !texts[i]!.includes("application/ld+json"));
    return {
      events,
      problems: [...missing.map((code) => `the page of ${code} has no events or cannot be read`), ...problems],
      // A page that answers without events is a country where nothing is on.
      partial: pages.some((page) => page.status === "rejected"),
    };
  },
  ccfddl: async (get, now) =>
    readCcfddl(String(await get("https://ccfddl.com/conference/allconf.yml")), now.getUTCFullYear()),
  databio: (get, now) =>
    yearly(get, now, (year) => `https://conferences.databio.org/conferences?year=${year}`, readDatabio),
  robotics: (get, now) =>
    yearly(
      get,
      now,
      (year) =>
        `https://raw.githubusercontent.com/torydebra/AwesomeRoboticsConferencesAndSchoolsList/HEAD/www/data/conf${year}.json`,
      readRobotics,
    ),
  ethereum: async (get) =>
    readEthereum(
      String(
        await get(
          "https://raw.githubusercontent.com/ethereum/ethereum-org-website/master/src/data/events/editions.json",
        ),
      ),
    ),
  "eu-agencies": readEu,
};

/** An `Error` stands for a source that could not be read at all. */
export async function readSources(
  now: Date,
  get: Get = politeGet(),
  list = ourList,
): Promise<Record<SourceId, Reading | Error>> {
  const read = await Promise.all(
    sourceIds.map(async (id) => {
      try {
        const reading = await readers[id](get, now, list);
        // Every source of others always has some, so it must have changed its form. Ours may be empty.
        if (reading.events.length === 0 && id !== "local") throw new Error("it has no usable events");
        return [id, reading] as const;
      } catch (error) {
        return [id, error instanceof Error ? error : new Error("unknown")] as const;
      }
    }),
  );
  return Object.fromEntries(read) as Record<SourceId, Reading | Error>;
}
