// The files of the events: what the browser reads, and what the next refresh compares with.
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import type { EventList, MergedEvent } from "../src/lib/events/types";
import { sources } from "../src/lib/sources/catalog";
import type { Kept } from "./combine";

/** A file is replaced only once it is written whole. */
async function replace(file: string, content: unknown) {
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(`${file}.new`, JSON.stringify(content));
  await rename(`${file}.new`, file);
}

export async function writeEvents(
  folder: string,
  { upcoming, past }: { upcoming: MergedEvent[]; past: MergedEvent[] },
  now: Date,
): Promise<void> {
  const list = (events: MergedEvent[]): EventList => ({ readAt: now.toISOString(), sources, events });
  await replace(path.join(folder, "events.json"), list(upcoming));
  await replace(path.join(folder, "past.json"), list(past));
}

export const writeKept = (file: string, kept: Partial<Kept>) => replace(file, kept);

export async function readKept(file: string): Promise<{ kept: Partial<Kept>; problem: string | null }> {
  try {
    const kept: unknown = JSON.parse(await readFile(file, "utf8"));
    if (typeof kept !== "object" || kept === null || !Object.values(kept).every(Array.isArray)) {
      throw new Error("another form");
    }
    return { kept: kept as Partial<Kept>, problem: null };
  } catch (error) {
    // The first refresh has no file.
    const missing = (error as NodeJS.ErrnoException).code === "ENOENT";
    return { kept: {}, problem: missing ? null : "what was kept cannot be read" };
  }
}
