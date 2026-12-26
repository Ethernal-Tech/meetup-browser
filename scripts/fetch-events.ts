// Reads every source and writes the files of the events. It fails without touching them when there
// is nothing to show, so that the last ones stay.
import path from "node:path";
import { sortTopics } from "../src/lib/ai/sort";
import { combine } from "./combine";
import { detailsOrNone } from "./details";
import { politeGet } from "./get";
import { directLinks, readLinks } from "./links";
import { publicGet } from "./public-get";
import { readSources } from "./read-sources";
import { readTopics, toSort, withTopics, writeTopics } from "./topics";
import { readKept, writeEvents, writeKept, writeLinks } from "./write-events";

const root = path.join(import.meta.dirname, "..");
/** Outside public/, so that it is not published. The GitHub Action caches it. */
const keptFile = path.join(root, ".data/readings.json");
/** Cached with it: where the pages of dev.events lead, so that each is read only once. */
const linksFile = path.join(root, ".data/links.json");
/** Cached with it: what the pages of organizers say, so that each is read once. */
const pagesFile = path.join(root, ".data/pages.json");
/** In the repository, so that every event is sorted only once. */
const topicsFile = path.join(import.meta.dirname, "topics.json");

const now = new Date();
const { kept: before, problem } = await readKept(keptFile);
const get = politeGet();
const readings = await readSources(now, get);
const devEvents = readings["dev-events"];
if (!(devEvents instanceof Error)) {
  const { events, links, problems } = await directLinks(devEvents.events, await readLinks(linksFile), get);
  devEvents.events = events;
  // At once: the pages took minutes to read, and what follows can still fail.
  await writeLinks(linksFile, links);
  // First, because only the first problems of a source are printed.
  devEvents.problems.unshift(...problems);
}
const { kept, upcoming, past, notes } = combine(before, readings, now);

// A warning is shown on the page of the run.
const warning = process.env.GITHUB_ACTIONS ? "::warning::" : "";
for (const note of [...(problem ? [problem] : []), ...notes]) console.log(`${warning}${note}`);
for (const [id, reading] of Object.entries(readings)) {
  if (reading instanceof Error) continue;
  console.log(`${id}: ${reading.events.length} read, ${reading.problems.length} problems`);
  // Such as which page could not be read. What a source wrote in them is quoted.
  for (const problem of reading.problems.slice(0, 5)) console.log(`  ${problem}`);
}

const remembered = await readTopics(topicsFile);
/** Optional. A free key is enough. */
const key = process.env.GEMINI_API_KEY;
if (key) {
  const { found, asked, problems } = await sortTopics(key, toSort(upcoming, past, remembered));
  Object.assign(remembered, found);
  for (const problem of problems) console.log(`${warning}${problem}`);
  console.log(`${Object.keys(found).length} events sorted by ${asked} questions`);
}

// Of events to come only. It never fails: without details the events are published all the same.
const { details, problems } = await detailsOrNone(upcoming, pagesFile, publicGet());
for (const problem of problems) console.log(`${warning}${problem}`);
console.log(`${Object.keys(details).length} events with details of their organizers`);
const described = upcoming.map((event) =>
  Object.hasOwn(details, event.id) ? { ...event, details: true as const } : event,
);

await writeEvents(
  path.join(root, "public/data"),
  { upcoming: withTopics(described, remembered), past: withTopics(past, remembered), details },
  now,
);
if (key) {
  const ids = Object.values(kept).flatMap((events) => events.map(({ id }) => id));
  await writeTopics(topicsFile, remembered, new Set(ids));
}
// After the events: if this fails, the next refresh only compares with older ones.
await writeKept(keptFile, kept);
console.log(
  `${toSort(upcoming, past, remembered).length} events not sorted by the AI. ` +
    `${upcoming.length} events to come and ${past.length} over, ` +
    `${[...upcoming, ...past].filter(({ alsoIn }) => alsoIn.length > 0).length} listed by more than one source`,
);
// A page that was not waited for may still be open, and would keep the job running. All is written.
process.exit();
