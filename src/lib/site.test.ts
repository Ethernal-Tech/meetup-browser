import { expect, test } from "vitest";
import { isShared, siteDescription } from "./site";

test("a key may only be stored where no other site can read it", () => {
  expect(isShared("/meetup-browser", "https://someone.github.io/meetup-browser")).toBe(true);
  expect(isShared("", "https://someone.github.io")).toBe(true);
  expect(isShared("/meetups", "https://example.com/meetups")).toBe(true);
  expect(isShared("", "")).toBe(true);
  expect(isShared("", "https://meetups.example.com")).toBe(false);
});

test("the description fits in previews, which cut longer ones", () => {
  expect(siteDescription.length).toBeLessThanOrEqual(160);
});
