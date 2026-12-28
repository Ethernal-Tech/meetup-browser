import { expect, test } from "vitest";
import { calendarOf } from "./calendar";
import type { MergedEvent } from "./types";

const now = new Date("2026-12-28T10:11:12.500Z");

const event = (id: string, rest: Partial<MergedEvent> = {}) =>
  ({
    id,
    title: id,
    startsAt: "2027-01-10",
    endsAt: null,
    venue: null,
    city: null,
    country: null,
    url: `https://example.com/${id}`,
    ...rest,
  }) as MergedEvent;

const lines = (text: string) => text.replaceAll("\r\n ", "").split("\r\n");

test("days and hours in a calendar", () => {
  const text = calendarOf(
    [
      event("one", { venue: "Hall 1", city: "Niš", country: "RS", url: "https://example.com/?a=1;b=2,3" }),
      event("three", { startsAt: "2026-12-31", endsAt: "2027-01-02", url: "javascript:alert(1)" }),
      event("hour", { startsAt: "2027-01-05T18:00:00+01:00", endsAt: "2027-01-05T20:30:00+01:00" }),
      event("open", { startsAt: "2027-01-05T18:00:00Z", endsAt: "2027-01-05T18:00:00Z", url: "https://a.b/\r\nX:1" }),
    ],
    now,
  );
  const stamp = "DTSTAMP:20261228T101112Z";
  expect(lines(text)).toEqual([
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Meetup Browser//EN",
    "BEGIN:VEVENT",
    "UID:one@meetup-browser",
    stamp,
    "DTSTART;VALUE=DATE:20270110",
    "DTEND;VALUE=DATE:20270111",
    "SUMMARY:one",
    "LOCATION:Hall 1\\, Niš\\, Serbia",
    "URL:https://example.com/?a=1;b=2,3",
    "END:VEVENT",
    "BEGIN:VEVENT",
    "UID:three@meetup-browser",
    stamp,
    "DTSTART;VALUE=DATE:20261231",
    "DTEND;VALUE=DATE:20270103",
    "SUMMARY:three",
    "END:VEVENT",
    "BEGIN:VEVENT",
    "UID:hour@meetup-browser",
    stamp,
    "DTSTART:20270105T170000Z",
    "DTEND:20270105T193000Z",
    "SUMMARY:hour",
    "URL:https://example.com/hour",
    "END:VEVENT",
    "BEGIN:VEVENT",
    "UID:open@meetup-browser",
    stamp,
    "DTSTART:20270105T180000Z",
    "SUMMARY:open",
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ]);
});

test("a title cannot add lines to the file", () => {
  const long = "Ћирилица и 🎉 ".repeat(20);
  const text = calendarOf([event("a", { title: `a;b,c\\d\r\nBEGIN:VEVENT\n\r${long}` })], now);
  const bytes = new TextEncoder();
  for (const line of text.split("\r\n")) {
    expect(bytes.encode(line).length).toBeLessThanOrEqual(75);
    // No character is split between two lines.
    expect(line).not.toMatch(/\p{Surrogate}/u);
  }
  expect(text.replaceAll("\r\n", "")).not.toMatch(/[\r\n]/);
  const all = lines(text);
  expect(all.filter((line) => line === "BEGIN:VEVENT")).toHaveLength(1);
  expect(all.filter((line) => line.startsWith("SUMMARY:"))).toEqual([
    `SUMMARY:a\\;b\\,c\\\\d\\nBEGIN:VEVENT\\n\\n${long}`,
  ]);
});
