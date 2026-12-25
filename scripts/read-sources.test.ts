import { expect, test } from "vitest";
import { readSources } from "./read-sources";

const now = new Date("2026-12-25T00:00:00Z");
const meetup = (id: string) =>
  `<script type="application/ld+json">${JSON.stringify({
    "@type": "EducationEvent",
    name: id,
    startDate: "2027-01-19T00:00:00.000+00:00",
    url: `https://dev.events/conferences/${id}`,
  })}</script>`;

test("a source that fails does not stop the others, and a page that fails is named", async () => {
  const read = await readSources(now, async (url) => {
    const country = /meetups\/EU\/(..)$/.exec(url)?.[1];
    if (!country || country === "HR") throw new Error("HTTP 500");
    return Buffer.from(country === "ME" ? "<html>" : meetup(country));
  });
  expect(read.owasp).toBeInstanceOf(Error);
  const meetups = read["dev-events"];
  if (meetups instanceof Error) throw meetups;
  expect(meetups.events).toHaveLength(8);
  expect(meetups.problems).toEqual([
    "the page of HR has no events or cannot be read",
    "the page of ME has no events or cannot be read",
  ]);
});

test("a source of which nothing can be used has failed", async () => {
  const read = await readSources(now, async () => Buffer.from('[{"id":"1","name":"A"}]'));
  expect(read["linux-foundation"]).toEqual(new Error("it has no usable events"));
});
