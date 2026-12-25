import { describe, expect, test } from "vitest";
import { newEvent } from "./new-event";
import type { EventDraft } from "./types";

const draft: EventDraft = {
  key: "evt-1",
  sourceId: "sample",
  kind: "meetup",
  title: "Selling to your first ten customers",
  startsAt: "2027-01-14T17:00:00Z",
  url: "https://example.com/events/1",
};

const made = (changes: object = {}) => {
  const result = newEvent({ ...draft, ...changes });
  if (!result.ok) throw new Error(result.problems.join("; "));
  return result.event;
};
const problems = (changes: object) => {
  const result = newEvent({ ...draft, ...changes });
  return result.ok ? [] : result.problems;
};

test("what the source does not say stays unknown", () => {
  expect(made()).toEqual({
    id: expect.stringMatching(/^sample-[0-9a-f]{12}$/),
    kind: "meetup",
    title: "Selling to your first ten customers",
    description: null,
    startsAt: "2027-01-14T17:00:00Z",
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
    url: "https://example.com/events/1",
    sourceId: "sample",
  });
});

test("what the source says is kept", () => {
  const known = {
    kind: "conference",
    description: "Two days about selling.",
    endsAt: "2027-01-15T16:00:00Z",
    timezone: "Europe/Belgrade",
    format: "hybrid",
    city: "Belgrade",
    country: "RS",
    venue: "Startit Center",
    topics: ["sales", "startups"],
    language: "sr",
    organizer: "Startit",
    provider: "Luma",
    price: "free",
  };
  expect(made(known)).toMatchObject(known);
});

describe("id", () => {
  test("stays when the title, the date and the address change", () => {
    const moved = { title: "New title", startsAt: "2027-02-01", url: "https://example.com/new" };
    expect(made(moved).id).toBe(made().id);
  });

  test("differs between events, and between sources", () => {
    const ids = [made().id, made({ key: "evt-2" }).id, made({ sourceId: "other" }).id];
    expect(new Set(ids).size).toBe(3);
  });
});

describe("time", () => {
  test("a day without an hour stays a day", () => {
    const event = made({ startsAt: "2027-03-01", endsAt: "2027-03-03" });
    expect([event.startsAt, event.endsAt]).toEqual(["2027-03-01", "2027-03-03"]);
  });

  test("an hour is kept in UTC", () => {
    const event = made({ startsAt: "2027-01-14T18:00:00+01:00", endsAt: "2027-01-14T20:30:00.000+01:00" });
    expect([event.startsAt, event.endsAt]).toEqual(["2027-01-14T17:00:00Z", "2027-01-14T19:30:00Z"]);
  });

  test("an event may end when it starts", () => {
    expect(made({ startsAt: "2027-03-01", endsAt: "2027-03-01" }).endsAt).toBe("2027-03-01");
  });

  test.each([
    ["an hour without a time zone", { startsAt: "2027-01-14T18:00:00" }, "startsAt"],
    ["a day that does not exist", { startsAt: "2027-02-30" }, "startsAt"],
    ["an hour on a day that does not exist", { startsAt: "2027-02-30T10:00:00Z" }, "startsAt"],
    ["an hour that does not exist", { startsAt: "2027-02-20T25:00:00Z" }, "startsAt"],
    ["words", { startsAt: "next Friday" }, "startsAt"],
    ["an end before the start", { endsAt: "2027-01-14T16:59:59Z" }, "endsAt"],
    ["an end that is a day when the start has an hour", { endsAt: "2027-01-15" }, "endsAt"],
    ["a time zone that does not exist", { timezone: "Europe/Novi_Sad" }, "timezone"],
  ])("refuses %s", (_, changes, field) => {
    expect(problems(changes)).toEqual([expect.stringMatching(new RegExp(`^${field}: `))]);
  });
});

describe("text", () => {
  test("spaces and new lines become one space", () => {
    const event = made({ title: "  AI \n\t meetup ", city: " Novi  Sad " });
    expect([event.title, event.city]).toEqual(["AI meetup", "Novi Sad"]);
  });

  test("empty text is unknown", () => {
    expect(made({ description: " \n ", venue: "" })).toMatchObject({ description: null, venue: null });
  });

  test("a long description is cut between words", () => {
    const { description } = made({ description: "word ".repeat(200) });
    expect(description).toMatch(/^(word )+word…$/);
    expect(description!.length).toBeLessThanOrEqual(300);
    expect(description!.length).toBeGreaterThan(290);
  });

  test("a description of 300 characters is not cut", () => {
    expect(made({ description: "a".repeat(300) }).description).toBe("a".repeat(300));
  });

  test("one endless word is cut too, but not inside an emoji", () => {
    expect(made({ description: "a".repeat(298) + "🎉🎉" }).description).toBe("a".repeat(298) + "…");
  });
});

describe("place and language", () => {
  test("codes are written in one way", () => {
    expect(made({ country: "rs", language: "SR" })).toMatchObject({ country: "RS", language: "sr" });
    expect(made({ country: "UK" }).country).toBe("GB");
  });

  test.each([
    ["the name of a country", { country: "Serbia" }, "country"],
    ["a country that does not exist", { country: "QX" }, "country"],
    ["the name of a language", { language: "Serbian" }, "language"],
    ["a language that does not exist", { language: "qx" }, "language"],
  ])("refuses %s", (_, changes, field) => {
    expect(problems(changes)).toEqual([expect.stringMatching(new RegExp(`^${field}: `))]);
  });
});

test("a topic stands once, and none is not the same as not sorted", () => {
  expect(made({ topics: ["ai", "sales", "ai"] }).topics).toEqual(["ai", "sales"]);
  expect(made({ topics: [] }).topics).toEqual([]);
});

// A list that somebody writes by hand is not checked by TypeScript.
test.each([
  ["no title", { title: " " }, "title"],
  ["a title that is not text", { title: 5 }, "title"],
  ["no key", { key: "" }, "key"],
  ["a kind that we do not have", { kind: "webinar" }, "kind"],
  ["a format that we do not have", { format: "remote" }, "format"],
  ["a price that we do not have", { price: "10 EUR" }, "price"],
  ["a topic that we do not have", { topics: ["ai", "cooking"] }, "topics"],
  ["a topic that every object has", { topics: ["toString"] }, "topics"],
  ["topics that are not a list", { topics: "ai" }, "topics"],
  ["a source id with other characters", { sourceId: "My source" }, "sourceId"],
  ["an address that runs a script", { url: "javascript:alert(1)" }, "url"],
  ["an address without a site", { url: "/events/1" }, "url"],
])("refuses %s", (_, changes, field) => {
  expect(problems(changes)).toEqual([expect.stringMatching(new RegExp(`^${field}: `))]);
});

test("every problem is named at once", () => {
  expect(problems({ title: "", url: "nowhere", startsAt: "soon" })).toHaveLength(3);
});
