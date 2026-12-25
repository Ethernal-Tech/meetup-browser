import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { readLocal } from "./local";

const entry = {
  title: "Dev Days Novi Sad",
  kind: "conference",
  startsAt: "2027-03-12",
  endsAt: "2027-03-13",
  city: "Novi Sad",
  country: "RS",
  venue: "Master centar",
  format: "in-person",
  organizer: "Dev Society",
  topics: ["software"],
  url: "https://devdays.example/",
};
const read = (...rows: unknown[]) => readLocal(JSON.stringify(rows));

test("reads an entry of our list", () => {
  const { events, problems } = read(entry);
  expect(problems).toEqual([]);
  expect(events).toEqual([expect.objectContaining({ ...entry, sourceId: "local", provider: null })]);
  expect(events[0]!.id).toMatch(/^local-[0-9a-f]{12}$/);
});

test("a wrong entry costs only itself", () => {
  const { events, problems } = read(
    { ...entry, citty: "Niš" },
    { ...entry, url: "javascript:alert(1)" },
    { ...entry, startsAt: undefined },
    null,
    { ...entry, title: "Another day" },
  );
  expect(events.map(({ title }) => title)).toEqual(["Another day"]);
  expect(problems).toHaveLength(4);
  expect(problems[0]).toContain('unknown field "citty"');
  expect(problems[1]).toContain("url:");
  expect(problems[2]).toContain("startsAt: is missing");
});

test("an entry cannot say that another source lists it", () => {
  expect(read({ ...entry, sourceId: "owasp", key: "x" }).events[0]!.sourceId).toBe("local");
});

test("a file that is no list is an error", () => {
  expect(() => readLocal("{}")).toThrow("not a list");
  expect(() => readLocal("[")).toThrow();
});

test("the list in the repository is right", () => {
  const file = readFileSync("data/local-events.json", "utf8");
  const { events, problems } = readLocal(file);
  expect(problems).toEqual([]);
  // Two entries of one event would be one here.
  expect(events).toHaveLength((JSON.parse(file) as unknown[]).length);
  for (const event of events) expect(event.country).toBe("RS");
});
