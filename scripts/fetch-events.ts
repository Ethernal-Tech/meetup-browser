// Reads every source and writes the files of the events. It fails without touching them when there
// is nothing to show, so that the last ones stay.
import path from "node:path";
import { combine } from "./combine";
import { readSources } from "./read-sources";
import { readKept, writeEvents, writeKept } from "./write-events";

const root = path.join(import.meta.dirname, "..");
/** Outside public/, so that it is not published. The GitHub Action caches it. */
const keptFile = path.join(root, ".data/readings.json");

const now = new Date();
const { kept: before, problem } = await readKept(keptFile);
const readings = await readSources(now);
const { kept, upcoming, past, notes } = combine(before, readings, now);

// A warning is shown on the page of the run.
const warning = process.env.GITHUB_ACTIONS ? "::warning::" : "";
for (const note of [...(problem ? [problem] : []), ...notes]) console.log(`${warning}${note}`);
for (const [id, reading] of Object.entries(readings)) {
  if (reading instanceof Error) continue;
  console.log(`${id}: ${reading.events.length} read, ${reading.problems.length} problems`);
}

await writeEvents(path.join(root, "public/data"), { upcoming, past }, now);
// After the events: if this fails, the next refresh only compares with older ones.
await writeKept(keptFile, kept);
console.log(
  `${upcoming.length} events to come and ${past.length} over, ` +
    `${[...upcoming, ...past].filter(({ alsoIn }) => alsoIn.length > 0).length} listed by more than one source`,
);
