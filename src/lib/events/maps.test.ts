import { expect, test } from "vitest";
import { mapsUrl } from "./maps";
import type { MergedEvent } from "./types";

const at = (place: Partial<MergedEvent>) =>
  mapsUrl({ venue: null, city: null, country: null, format: "in-person", ...place } as MergedEvent);

const search = "https://www.google.com/maps/search/?api=1&query=";

test("a place becomes a map address", () => {
  expect(at({ city: "Niš", country: "RS" })).toBe(`${search}Ni%C5%A1%2C%20Serbia`);
  expect(at({ venue: "Science Park", city: "Niš", country: "RS" })).toBe(`${search}Science%20Park%2C%20Ni%C5%A1%2C%20Serbia`);
  expect(at({ country: "RS" })).toBe(`${search}Serbia`);
  expect(at({ city: "Niš" })).toBe(`${search}Ni%C5%A1`);
});

test("odd places cannot change the address", () => {
  const url = new URL(at({ city: "A&B #1", country: "RS" })!);
  expect(url.origin + url.pathname).toBe("https://www.google.com/maps/search/");
  expect([...url.searchParams.keys()]).toEqual(["api", "query"]);
  expect(url.searchParams.get("query")).toBe("A&B #1, Serbia");
  expect(url.hash).toBe("");
  // Half of a pair of characters must not break the page.
  expect(() => at({ city: "Ni\ud800š" })).not.toThrow();
});

test("there is no map without a place to show", () => {
  expect(at({})).toBeNull();
  expect(at({ venue: "Science Park" })).toBeNull();
  expect(at({ format: "online" })).toBeNull();
  expect(at({ format: "online", city: "Niš", country: "RS" })).toBeNull();
});
