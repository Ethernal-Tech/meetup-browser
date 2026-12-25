import { describe, expect, test } from "vitest";
import type { Reading } from "../src/lib/sources/gather";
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
  expect(meetups.partial).toBe(true);
  expect(meetups.problems).toEqual([
    "the page of HR has no events or cannot be read",
    "the page of ME has no events or cannot be read",
  ]);
});

test("a page without events does not make the reading a part", async () => {
  const read = await readSources(now, async (url) => {
    const country = /meetups\/EU\/(..)$/.exec(url)?.[1];
    if (!country) throw new Error("HTTP 500");
    return Buffer.from(country === "ME" ? "<html>" : meetup(country));
  });
  const meetups = read["dev-events"];
  if (meetups instanceof Error) throw meetups;
  expect(meetups.partial).toBe(false);
});

test("a source of which nothing can be used has failed", async () => {
  const read = await readSources(now, async () => Buffer.from('[{"id":"1","name":"A"}]'));
  expect(read["linux-foundation"]).toEqual(new Error("it has no usable events"));
});

const databio = (year: string) =>
  JSON.stringify([
    { id: `a-${year}`, name: "A", location: "Boston, MA", start_date: `${year}-05-01`, link: "https://a.example/" },
  ]);
const robotics = (year: string) =>
  JSON.stringify([{ name: "R", start: `${year}-05-01`, country: "Japan", link: "https://r.example/" }]);

describe("a year that is not there yet", () => {
  const read = (failure: string) =>
    readSources(now, async (url) => {
      const year = /(\d{4})(\.json)?$/.exec(url)?.[1];
      if (year === "2027") throw new Error(failure);
      if (url.includes("databio")) return Buffer.from(databio(year!));
      if (url.includes("AwesomeRobotics")) return Buffer.from(robotics(year!));
      throw new Error("HTTP 500 of another");
    });

  test("is no fault when the address is not found", async () => {
    const found = await read("HTTP 404 of host");
    for (const id of ["databio", "robotics"] as const) {
      expect(found[id]).toMatchObject({ partial: false, problems: [] });
      expect((found[id] as Reading).events).toHaveLength(1);
    }
  });

  test("makes the reading a part when it fails in another way", async () => {
    const found = await read("HTTP 500 of host");
    for (const id of ["databio", "robotics"] as const) {
      expect(found[id]).toMatchObject({ partial: true, problems: ["the list of 2027 cannot be read"] });
    }
  });

  test("leaves no source when every year fails", async () => {
    const found = await readSources(now, async () => {
      throw new Error("HTTP 500 of host");
    });
    expect(found.databio).toEqual(new Error("HTTP 500 of host"));
    expect(found.robotics).toEqual(new Error("HTTP 500 of host"));
  });
});
