import { expect, test } from "vitest";
import type { EventDraft } from "../events/types";
import { gather, keysOf, plainText } from "./gather";

const draft = (changes: Partial<EventDraft> = {}): EventDraft => ({
  key: "1",
  sourceId: "sample",
  kind: "meetup",
  title: "AI evening",
  startsAt: "2027-01-14",
  url: "https://example.com/1",
  ...changes,
});

test("a wrong event is left out and named, and does not stop the others", () => {
  const { events, problems } = gather([1, 2, 3], (row) => {
    if (row === 1) throw new Error("no date");
    return draft({ key: String(row), url: row === 2 ? "nowhere" : "https://example.com/3" });
  });
  expect(events.map(({ url }) => url)).toEqual(["https://example.com/3"]);
  expect(problems).toEqual([
    "row 1 cannot be read",
    '"AI evening": url: "nowhere" is not an address of a page',
  ]);
});

test("what a reader warns of is named, and the event stays", () => {
  const { events, problems } = gather([1], (_, warn) => {
    warn("unknown country", "Atlantis\n::add-mask::a");
    return draft();
  });
  expect(events).toHaveLength(1);
  expect(problems).toEqual(['"AI evening": unknown country "Atlantis ::add-mask::a"']);
});

test("a row that is not meant for us is skipped without a problem", () => {
  expect(gather([1], () => null)).toEqual({ events: [], problems: [] });
});

test("an event that stands twice comes once, with the topics of both", () => {
  const { events } = gather([["ai"], ["software"], null] as const, (topics) =>
    draft({ topics: topics && [...topics] }),
  );
  expect(events.map(({ topics }) => topics)).toEqual([["ai", "software"]]);
});

test("where one registers comes from the address", () => {
  const providerOf = (url: string) => gather([url], () => draft({ url })).events[0]!.provider;
  expect(providerOf("https://www.meetup.com/a/events/1/")).toBe("Meetup");
  expect(providerOf("https://lu.ma/x")).toBe("Luma");
  expect(providerOf("https://www.eventbrite.co.uk/e/1")).toBe("Eventbrite");
  expect(providerOf("https://dev.events/conferences/1")).toBe("dev.events");
  expect(providerOf("https://notmeetup.com/")).toBeNull();
  expect(providerOf("https://meetup.com.example.org/")).toBeNull();
});

test("two editions with one name and address have two keys, and other keys have only the year", () => {
  const rows = [
    { url: "https://a.dev", name: "A", day: "2027-05-12" },
    { url: "https://a.dev", name: "A", day: "2027-11-03" },
    { url: "https://b.dev", name: "B", day: "2027-05-12" },
    { url: "https://b.dev", name: "B", day: "2027-05-12" },
  ];
  expect(keysOf(rows)).toEqual([
    "https://a.dev A 2027-05-12",
    "https://a.dev A 2027-11-03",
    "https://b.dev B 2027",
    "https://b.dev B 2027",
  ]);
});

test("the named characters that pages use are read", () => {
  const written = [
    "It&rsquo;s &lsquo;here&rsquo; &ndash; &ldquo;now&rdquo; &mdash; soon&hellip;",
    "Caf&eacute; &Eacute;cole Z&uuml;rich &szlig; &times; &yuml; &copy; &deg; &frac12; m&sup2; &laquo;a&raquo;",
    "Ni&scaron; &Scaron;abac &Ccaron;a&ccaron;ak &Dstrok;&dstrok; &Cacute;&cacute; &Zcaron;&zcaron; &euro;5 &bull; &trade;",
    "&AMP; &Lt; a&nbsp;b &ensp;c &unknown; &Rsquo; & rsquo;",
  ];
  expect(written.map(plainText)).toEqual([
    "It\u2019s \u2018here\u2019 \u2013 \u201cnow\u201d \u2014 soon\u2026",
    "Café École Zürich ß × ÿ © ° ½ m² «a»",
    "Niš Šabac Čačak Đđ Ćć Žž €5 • ™",
    // A name counts as it is written, and only the oldest ones in capitals too.
    "& < a b \u2002c &unknown; &Rsquo; & rsquo;",
  ]);
});
