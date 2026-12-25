// Shows what each source gives today. It changes nothing.
import { readSources } from "./read-sources";

const now = new Date();
const today = now.toISOString().slice(0, 10);
let failed = false;
for (const [id, reading] of Object.entries(await readSources(now))) {
  if (reading instanceof Error) {
    failed = true;
    // The message can hold text of the source. A new line in it would be a command to GitHub.
    console.log(`${id}: could not be read: ${JSON.stringify(reading.message.slice(0, 200))}`);
    continue;
  }
  const { events, problems } = reading;
  const coming = events.filter(({ startsAt, endsAt }) => (endsAt ?? startsAt).slice(0, 10) >= today);
  const count = (key: "kind" | "format", value: string) =>
    coming.filter((event) => event[key] === value).length;
  console.log(
    `${id}: ${events.length} events, ${coming.length} to come: ${count("kind", "meetup")} meetups, ` +
      `${count("kind", "conference")} conferences, ${count("format", "online")} online, ` +
      `${coming.filter(({ country }) => country === "RS").length} in Serbia, ` +
      `${coming.filter(({ topics }) => topics).length} with a topic. ${problems.length} problems`,
  );
  for (const problem of problems.slice(0, 10)) console.log(`  ${problem}`);
}
if (failed) process.exitCode = 1;
