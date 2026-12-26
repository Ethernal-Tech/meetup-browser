// The topics of the events. What the AI said is remembered in topics.json, which is in the repository,
// so that every event is asked about once.
import { readFile, rename, writeFile } from "node:fs/promises";
import { keywordTopics } from "../src/lib/events/keywords";
import { groupOf, topics, type TopicId } from "../src/lib/events/topics";
import type { MergedEvent } from "../src/lib/events/types";
import { heldUntilSorted } from "../src/lib/sources/catalog";

/** By the id of the event. */
export type Remembered = Record<string, TopicId[]>;

export function withTopics(events: MergedEvent[], remembered: Remembered): MergedEvent[] {
  return events.map((event) => {
    if (Object.hasOwn(remembered, event.id)) return { ...event, topics: remembered[event.id]! };
    if ([event.sourceId, ...event.alsoIn].every((id) => (heldUntilSorted as ReadonlySet<string>).has(id))) {
      return { ...event, topics: [] };
    }
    const found = [...new Set([...(event.topics ?? []), ...keywordTopics(event.title, event.description)])]
      // Only the AI gives a domain, wherever the topic came from.
      .filter((topic) => groupOf(topic) !== "domain");
    // Not sorted yet, which is another thing than belonging to no topic.
    return { ...event, topics: found.length > 0 ? found : null };
  });
}

/** What the AI has not been asked about, the most needed first. Both lists are in order of time. */
export const toSort = (upcoming: MergedEvent[], past: MergedEvent[], remembered: Remembered) =>
  [...upcoming, ...past.toReversed()].filter((event) => !Object.hasOwn(remembered, event.id));

/** Throws on a broken file, which would else be written over with the little of one day. */
export async function readTopics(file: string): Promise<Remembered> {
  let text: string;
  try {
    text = await readFile(file, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return {};
    throw error;
  }
  const read: unknown = JSON.parse(text);
  const known = (topic: unknown) => typeof topic === "string" && Object.hasOwn(topics, topic);
  const right =
    typeof read === "object" &&
    read !== null &&
    !Array.isArray(read) &&
    Object.values(read).every((named) => Array.isArray(named) && named.every(known));
  if (!right) throw new Error("the file of the topics has another form");
  return read as Remembered;
}

/** Forgets the events that are not kept any more. One event a line, so that a change can be read. */
export async function writeTopics(file: string, remembered: Remembered, kept: ReadonlySet<string>) {
  const lines = Object.keys(remembered)
    .filter((id) => kept.has(id))
    .sort()
    .map((id) => `  ${JSON.stringify(id)}: ${JSON.stringify(remembered[id])}`);
  await writeFile(`${file}.new`, `{\n${lines.join(",\n")}\n}\n`);
  await rename(`${file}.new`, file);
}
