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
  // Another way to make it would change the id of every stored event.
  test("is always made in the same way", () => {
    expect(made().id).toBe("sample-7b409f932d2c");
  });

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

  test("an hour keeps the day and the offset of the place", () => {
    const event = made({ startsAt: "2027-01-14T00:30+02:00", endsAt: "2027-01-14T02:30:00.000+02:00" });
    expect([event.startsAt, event.endsAt]).toEqual(["2027-01-14T00:30:00+02:00", "2027-01-14T02:30:00+02:00"]);
  });

  test("the start and the end are compared as moments, also with different offsets", () => {
    const startsAt = "2027-01-14T18:00:00+01:00";
    expect(made({ startsAt, endsAt: "2027-01-14T17:30:00Z" }).endsAt).toBe("2027-01-14T17:30:00Z");
    expect(problems({ startsAt, endsAt: "2027-01-14T18:30:00+02:00" })).toHaveLength(1);
  });

  test("a time zone is written in one way", () => {
    expect(made({ timezone: "Europe/Kyiv" }).timezone).toBe("Europe/Kyiv");
    expect(made({ timezone: "Europe/BELGRADE" }).timezone).toBe("Europe/Belgrade");
    expect(made({ timezone: "Etc/UTC" }).timezone).toBe("UTC");
  });

  test("an event may end when it starts", () => {
    expect(made({ startsAt: "2027-03-01", endsAt: "2027-03-01" }).endsAt).toBe("2027-03-01");
  });

  test.each([
    ["an hour without a time zone", { startsAt: "2027-01-14T18:00:00" }, "startsAt"],
    ["a day that does not exist", { startsAt: "2027-02-30" }, "startsAt"],
    ["an hour on a day that does not exist", { startsAt: "2027-02-30T10:00:00Z" }, "startsAt"],
    ["an hour that does not exist", { startsAt: "2027-02-20T25:00:00Z" }, "startsAt"],
    ["the hour 24", { startsAt: "2027-02-20T24:00:00Z" }, "startsAt"],
    ["a year that must be a mistake", { startsAt: "0027-02-20" }, "startsAt"],
    ["an offset that does not exist", { startsAt: "2027-02-20T10:00:00+99:00" }, "startsAt"],
    ["words", { startsAt: "next Friday" }, "startsAt"],
    ["an end before the start", { endsAt: "2027-01-14T16:59:59Z" }, "endsAt"],
    ["an end that is a day when the start has an hour", { endsAt: "2027-01-15" }, "endsAt"],
    ["a time zone that does not exist", { timezone: "Europe/Novi_Sad" }, "timezone"],
    ["an offset as a time zone", { timezone: "+01:00" }, "timezone"],
    ["a short name as a time zone", { timezone: "CET" }, "timezone"],
    ["a time zone in small letters", { timezone: "europe/belgrade" }, "timezone"],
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

  test("characters that one cannot see are left out, but emoji stay whole", () => {
    expect(made({ title: "AI\u200b \u202emeetup\u0000 👩‍💻" }).title).toBe("AI meetup 👩‍💻");
    expect(made({ title: "AI \u200b meetup" }).title).toBe("AI meetup");
  });

  // Such characters can carry a whole sentence, which only the chatbot would read.
  test("text cannot hide in variation selectors or tags", () => {
    const hidden = "\u{E0149}\u{E0156}\u{E0100}\u{E0049}\u{E0067}\ufe01";
    expect(made({ description: `Hello${hidden}` }).description).toBe("Hello");
  });

  test.each(["\u200b", "\u200d\u200c", "\u3164", "\uffa0", "\u2800", "\ufe0f", "\u034f"])(
    "a title that one cannot see is missing: %j",
    (title) => {
      expect(problems({ title })).toEqual(["title: is missing"]);
    },
  );

  test("nor in a row of joiners, or in characters without a meaning", () => {
    const { description } = made({ description: `Hello${"\u200d\u200c\ufe0f".repeat(90)}` });
    expect(description).toBe("Hello\u200d");
    expect(made({ description: "Hello\ue041\u{40041}" }).description).toBe("Hello");
  });

  test("emoji made of several stay whole", () => {
    expect(made({ title: "Hack ❤️‍🔥 👩‍💻 🏳️‍🌈 1️⃣" }).title).toBe("Hack ❤️‍🔥 👩‍💻 🏳️‍🌈 1️⃣");
  });

  test("half of an emoji does not stay", () => {
    expect(made({ title: "\ud83c AI" }).title).toBe("AI");
    expect(problems({ title: "\ud83c" })).toEqual(["title: is missing"]);
  });

  test("a huge text is refused before it is read", () => {
    expect(problems({ description: "a".repeat(100_001) })).toEqual([expect.stringMatching(/^description: /)]);
  });

  test("a long title or name is cut too", () => {
    const { title, venue } = made({ title: "word ".repeat(200), venue: "word ".repeat(200) });
    for (const value of [title, venue]) {
      expect(value).toMatch(/word…$/);
      expect(value!.length).toBeLessThanOrEqual(200);
    }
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
    expect(made({ country: "xk" }).country).toBe("RS");
    expect(made({ language: "en-US" }).language).toBe("en");
    expect(made({ language: "sr-Latn-RS" }).language).toBe("sr");
    expect(made({ language: "iw" }).language).toBe("he");
    // The new code of this one has three letters.
    expect(made({ language: "tl" }).language).toBe("tl");
  });

  test.each([
    ["the name of a country", { country: "Serbia" }, "country"],
    ["a country that does not exist", { country: "QX" }, "country"],
    ["a region that is not a country", { country: "EU" }, "country"],
    ["an unknown region", { country: "ZZ" }, "country"],
    ["a country that is no more", { country: "SU" }, "country"],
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
  ["an address that leads into our own site", { url: "https:events/1" }, "url"],
  ["an address with too many slashes", { url: "https:///events/1" }, "url"],
  ["an address that is too long", { url: `https://example.com/${"a".repeat(2048)}` }, "url"],
  ["an address that is too long once it is encoded", { url: `https://example.com/${"é".repeat(500)}` }, "url"],
  ["an address with a name and a password", { url: "https://luma.com:x@example.com/" }, "url"],
])("refuses %s", (_, changes, field) => {
  expect(problems(changes)).toEqual([expect.stringMatching(new RegExp(`^${field}: `))]);
});

test("an address is stored as browsers read it", () => {
  expect(made({ url: 'HTTPS://Example.com/a b"><b>' }).url).toBe("https://example.com/a%20b%22%3E%3Cb%3E");
});

test.each([[null], [undefined], ["text"], [["a", "list"]]])("refuses %j in place of an event", (entry) => {
  expect(newEvent(entry as unknown as EventDraft)).toEqual({ ok: false, problems: ["is not an event"] });
});

describe("fields that a reader does not fill", () => {
  test.each([
    ["a typing mistake", { citty: "Belgrade" }, "citty"],
    ["an id of its own", { id: "sample-1" }, "id"],
    // An object literal would set the prototype instead.
    ["a name that every object has", JSON.parse('{"__proto__": 1}'), "__proto__"],
  ])("refuses %s", (_, changes, field) => {
    const entry = Object.assign(Object.create(null), draft);
    for (const name of Object.keys(changes)) Object.defineProperty(entry, name, { value: 1, enumerable: true });
    expect(newEvent(entry)).toEqual({ ok: false, problems: [`unknown field "${field}"`] });
  });

  test("only the first ones are named", () => {
    const many = Object.fromEntries(Array.from({ length: 1000 }, (_, i) => [`field${i}`, 1]));
    expect(problems(many)).toHaveLength(4);
    expect(problems(many)[3]).toBe("997 more unknown fields");
  });
});

// The log of a GitHub Action takes a line that starts with "::", or has "##[", for a command.
test("a problem cannot give commands to the log, and is short", () => {
  const hostile = `x\n::add-mask::a\r\u001b[31m\u2028##[add-mask]a${"b".repeat(5000)}`;
  const found = problems({
    kind: hostile,
    format: hostile,
    price: hostile,
    topics: [hostile],
    country: hostile,
    language: hostile,
    timezone: hostile,
    startsAt: hostile,
    url: hostile,
    sourceId: hostile,
    "::add-mask::a": 1,
    [hostile]: 1,
  });
  expect(found).toHaveLength(12);
  for (const problem of found) {
    expect(problem).not.toMatch(/^\s*::|##\[|[\p{Cc}\u2028]/u);
    expect(problem.length).toBeLessThan(250);
  }
});

test("every problem is named at once", () => {
  expect(problems({ title: "", url: "nowhere", startsAt: "soon" })).toHaveLength(3);
});
