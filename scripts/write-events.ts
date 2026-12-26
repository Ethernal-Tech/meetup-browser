// The files of the events: what the browser reads, and what the next refresh compares with or remembers.
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { newEvent } from "../src/lib/events/new-event";
import type { Detail, EventList, ListedEvent, MergedEvent } from "../src/lib/events/types";
import { sourceIds, sources } from "../src/lib/sources/catalog";
import type { Kept } from "./combine";
import type { Pages } from "./details";
import type { Links } from "./links";

/** A file is replaced only once it is written whole. */
async function replace(file: string, content: unknown) {
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(`${file}.new`, JSON.stringify(content));
  await rename(`${file}.new`, file);
}

export async function writeEvents(
  folder: string,
  { upcoming, past, details }: { upcoming: MergedEvent[]; past: MergedEvent[]; details: Record<string, Detail> },
  now: Date,
): Promise<void> {
  const list = (events: MergedEvent[]): EventList => ({ readAt: now.toISOString(), sources, events });
  // First, so that no event says it has an entry before the entry is there.
  await replace(path.join(folder, "details.json"), { readAt: now.toISOString(), events: details });
  await replace(path.join(folder, "events.json"), list(upcoming));
  await replace(path.join(folder, "past.json"), list(past));
}

export const writeKept = (file: string, kept: Partial<Kept>) => replace(file, kept);

export const writeLinks = (file: string, links: Links) => replace(file, links);

export const writePages = (file: string, pages: Pages) => replace(file, pages);

/** A missing or broken cache means no pages. `readDetails` checks every entry. */
export async function readPages(file: string): Promise<Pages> {
  try {
    const read: unknown = JSON.parse(await readFile(file, "utf8"));
    return typeof read === "object" && read !== null && !Array.isArray(read) ? (read as Pages) : {};
  } catch {
    return {};
  }
}

/** The event as a reader would make it today, with the id it has, or `null`. */
function checked(value: unknown, sourceId: string): ListedEvent | null {
  if (typeof value !== "object" || value === null) return null;
  const { id, ...rest } = value as ListedEvent;
  if (rest.sourceId !== sourceId || !new RegExp(`^${sourceId}-[0-9a-f]{12}$`).test(id)) return null;
  const made = newEvent({ ...rest, key: id });
  return made.ok ? { ...made.event, id } : null;
}

/** The cache could have been changed, and the rules could be stricter now than when it was written. */
export async function readKept(file: string): Promise<{ kept: Partial<Kept>; problem: string | null }> {
  try {
    const read: unknown = JSON.parse(await readFile(file, "utf8"));
    if (typeof read !== "object" || read === null || !Object.values(read).every(Array.isArray)) {
      throw new Error("another form");
    }
    const kept: Partial<Kept> = {};
    let wrong = 0;
    for (const id of sourceIds) {
      const events = (read as Record<string, unknown[] | undefined>)[id];
      if (!events) continue;
      kept[id] = events.map((event) => checked(event, id)).filter((event) => event !== null);
      wrong += events.length - kept[id].length;
    }
    return { kept, problem: wrong > 0 ? `${wrong} kept events are wrong and left out` : null };
  } catch (error) {
    // The first refresh has no file.
    const missing = (error as NodeJS.ErrnoException).code === "ENOENT";
    return { kept: {}, problem: missing ? null : "what was kept cannot be read" };
  }
}
