import { expect, test } from "vitest";
import { idsOf, listOf } from "./list";
import { merge } from "./merge";
import { parseQuery } from "./query";
import type { ListedEvent } from "./types";

function event(rest: Partial<ListedEvent>): ListedEvent {
  return {
    id: `${rest.sourceId ?? "owasp"}-1`,
    kind: "conference",
    title: "Code Summit 2027",
    description: null,
    startsAt: "2027-03-10",
    endsAt: null,
    timezone: null,
    format: "unknown",
    city: null,
    country: null,
    venue: null,
    topics: null,
    language: null,
    organizer: null,
    provider: null,
    price: "unknown",
    url: "https://codesummit.example/2027",
    sourceId: "owasp",
    ...rest,
  };
}

/** The same place on the web, with a title that does not match. */
const elsewhere = { sourceId: "confs-tech", title: "Another name" } as const;
/** The same title, with an address that does not match. */
const renamed = { sourceId: "confs-tech", url: "https://confs.example/code-summit" } as const;

test.each([
  "http://www.codesummit.example/2027/",
  "https://CodeSummit.example/2027?utm_source=x&ref=y",
  "https://codesummit.example/2027#tickets",
])("one event when the address is the same: %s", (url) => {
  expect(merge([event({}), event({ ...elsewhere, url })])).toHaveLength(1);
});

test.each([
  "https://codesummit.example/2028",
  "https://codesummit.example/2027?city=nis",
  "https://codesummit.example/2027#/nis",
])("two events when the address leads elsewhere: %s", (url) => {
  expect(merge([event({}), event({ ...elsewhere, url })])).toHaveLength(2);
});

test("the same address at another time is another event", () => {
  const next = event({ ...elsewhere, startsAt: "2027-03-12" });
  expect(merge([event({}), next])).toHaveLength(2);
  // Unless it is one of the days of a longer one.
  expect(merge([event({ endsAt: "2027-03-12" }), next])).toHaveLength(1);
});

test.each([
  { title: "CODE summit" },
  { title: "Códe-Summit: 2028" },
  { title: "Code Summit ’27" },
  { startsAt: "2027-03-12" },
  { city: "Niš" },
])("one event when the title is the same and the days are near: %o", (rest) => {
  expect(merge([event({}), event({ ...renamed, ...rest })])).toHaveLength(1);
});

test.each([
  { startsAt: "2027-03-13" },
  { city: "Novi Sad" },
  { country: "HU" },
  { title: "Code Summit Europe" },
])("two events when they differ in more than the writing: %o", (rest) => {
  const first = event({ city: "Niš", country: "RS" });
  expect(merge([first, event({ ...renamed, ...rest })])).toHaveLength(2);
});

test("a number that is not a year is part of the title", () => {
  const second = event({ ...renamed, title: "Java 20" });
  expect(merge([event({ title: "Java" }), second])).toHaveLength(2);
});

test("a title of signs alone says nothing", () => {
  const first = event({ title: "2027" });
  expect(merge([first, event({ ...renamed, title: "2027" })])).toHaveLength(2);
});

test("two events of one source are never made one", () => {
  const merged = merge([event({}), event({ id: "owasp-2" })]);
  expect(merged).toHaveLength(2);
  const three = merge([event({}), event({ id: "owasp-2" }), event({ sourceId: "confs-tech" })]);
  expect(three.map(({ alsoIn }) => alsoIn)).toEqual([["confs-tech"], []]);
});

test("the source that counts first gives the values, the others fill what it left out", () => {
  const [merged] = merge([
    event({ sourceId: "dev-events", title: "code summit", city: "Belgrade", price: "paid" }),
    event({ sourceId: "confs-tech", format: "in-person", city: "Niš", topics: ["ai"], language: "sr" }),
    event({ topics: ["security"], description: "About code." }),
  ]);
  expect(merged).toEqual({
    ...event({ topics: ["security", "ai"], description: "About code." }),
    format: "in-person",
    city: "Niš",
    language: "sr",
    price: "paid",
    alsoIn: ["confs-tech", "dev-events"],
    alsoIds: ["confs-tech-1", "dev-events-1"],
  });
});

test("a country is not taken from an event in another city", () => {
  const [merged] = merge([
    event({ city: "Berlin" }),
    event({ ...elsewhere, city: "Paris", country: "FR" }),
  ]);
  expect(merged!.country).toBeNull();
});

test("where one registers belongs to the address that stays", () => {
  const [merged] = merge([event({}), event({ ...renamed, provider: "Glue Up" })]);
  expect(merged!.provider).toBeNull();
});

test.each([
  ["2027-03-10", "2027-03-11", "2027-03-11"],
  ["2027-03-10", "2027-03-11T17:00:00+01:00", "2027-03-11"],
  ["2027-03-10T09:00:00+01:00", "2027-03-10T17:00:00+01:00", "2027-03-10T17:00:00+01:00"],
  // A day says nothing of the hour, and an end before the start is wrong.
  ["2027-03-10T09:00:00+01:00", "2027-03-11", null],
  ["2027-03-11", "2027-03-10", null],
])("an end is taken only when it fits the start: %s, %s", (startsAt, endsAt, expected) => {
  const [merged] = merge([event({ startsAt }), event({ ...renamed, startsAt, endsAt })]);
  expect(merged!.endsAt).toBe(expected);
});

test("a merged event is found by each id", () => {
  const merged = merge([event({}), event(elsewhere)]);
  expect(merged[0]!.alsoIds).toEqual(["confs-tech-1"]);
  const found = (id: string) =>
    listOf(merged, parseQuery(new URLSearchParams(`pick=${id}`)), { today: "2026-12-25", zone: "UTC" });
  expect(found("confs-tech-1")).toEqual(merged);
  expect(found("owasp-1")).toEqual(merged);
  expect(found("dev-events-1")).toEqual([]);
});

test("every merged id is kept", () => {
  const alone = event({ id: "owasp-2", title: "Java days", url: "https://java.example/" });
  const [three, one] = merge([event({}), event(elsewhere), event({ ...renamed, sourceId: "dev-events" }), alone]);
  expect(idsOf(three!)).toEqual(["owasp-1", "confs-tech-1", "dev-events-1"]);
  expect(one!.alsoIds).toBeUndefined();
  expect(idsOf(one!)).toEqual(["owasp-2"]);
});
