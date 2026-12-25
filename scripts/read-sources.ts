// Reads every source at its real address.
import { sourceIds, type SourceId } from "../src/lib/sources/catalog";
import { readConfsTech } from "../src/lib/sources/confs-tech";
import { readDevEvents } from "../src/lib/sources/dev-events";
import { readDevelopersEvents } from "../src/lib/sources/developers-events";
import type { Reading } from "../src/lib/sources/gather";
import { readLinuxFoundation } from "../src/lib/sources/linux-foundation";
import { readOwasp } from "../src/lib/sources/owasp";
import { filesOfTar } from "../src/lib/sources/tar";
import { politeGet, type Get } from "./get";

/** Serbia and its neighbours. Each page also has the online meetups. */
const near = ["RS", "BA", "HR", "ME", "MK", "SI", "AL", "BG", "RO", "HU"];

const readers: Record<SourceId, (get: Get, now: Date) => Promise<Reading>> = {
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
};

/** An `Error` stands for a source that could not be read at all. */
export async function readSources(
  now: Date,
  get: Get = politeGet(),
): Promise<Record<SourceId, Reading | Error>> {
  const read = await Promise.all(
    sourceIds.map(async (id) => {
      try {
        const reading = await readers[id](get, now);
        // Every source always has some, so it must have changed its form.
        if (reading.events.length === 0) throw new Error("it has no usable events");
        return [id, reading] as const;
      } catch (error) {
        return [id, error instanceof Error ? error : new Error("unknown")] as const;
      }
    }),
  );
  return Object.fromEntries(read) as Record<SourceId, Reading | Error>;
}
