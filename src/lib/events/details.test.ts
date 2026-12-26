import { expect, test } from "vitest";
import { detailOf, hasDetails, priceText } from "./details";
import type { MergedEvent } from "./types";

const event = (rest: Partial<MergedEvent> = {}): MergedEvent => ({
  id: "owasp-0123456789ab",
  kind: "meetup",
  title: "Plain",
  description: null,
  startsAt: "2027-03-12",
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
  url: "https://example.com/plain",
  sourceId: "owasp",
  alsoIn: [],
  ...rest,
});

test("an event has details when there is more to it than its row", () => {
  // A city and a price stand in the row already.
  expect(hasDetails(event({ city: "Niš", country: "RS", price: "free" }))).toBe(false);
  for (const more of [{ details: true as const }, { description: "Talks." }, { organizer: "AI Guild" }, { venue: "Hall 1" }]) {
    expect(hasDetails(event(more))).toBe(true);
  }
});

test("a price is free or paid, never an amount, and that of the source wins", () => {
  const paid = { price: { kind: "paid" as const, amount: 1299, currency: "USD" } };
  expect(priceText(event(), paid)).toBe("Paid");
  expect(priceText(event(), { price: { kind: "free" } })).toBe("Free");
  expect(priceText(event({ price: "free" }), paid)).toBe("Free");
  expect(priceText(event({ price: "paid" }))).toBe("Paid");
  expect(priceText(event())).toBeNull();
  expect(priceText(event(), {})).toBeNull();
});

test("reads of an entry only its words and whether it is free", () => {
  const events = { "owasp-0123456789ab": { description: "Talks.", price: { kind: "paid", amount: 5, currency: "EUR" }, more: 1 } };
  expect(detailOf(events, "owasp-0123456789ab")).toEqual({ description: "Talks.", price: { kind: "paid" } });
  expect(detailOf(events, "owasp-ffffffffffff")).toEqual({});
});

test("leaves out what has another shape, whatever it is", () => {
  const read = (entry: unknown) => detailOf({ a: entry }, "a");
  for (const entry of [null, 7, "words", [], true, { description: 7 }, { description: {} }, { description: "  " }]) {
    expect(read(entry)).toEqual({});
  }
  for (const price of [null, "free", [], {}, { kind: "cheap" }, { kind: ["free"] }, { kind: "toString" }]) {
    expect(read({ description: "Talks.", price })).toEqual({ description: "Talks." });
  }
  // A name of every object is no entry.
  expect(detailOf({}, "constructor")).toEqual({});
});
