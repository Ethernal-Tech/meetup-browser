import { expect, test } from "vitest";
import { siteDescription, siteName } from "./site";

test("the description fits in previews, which cut longer ones", () => {
  expect(siteDescription.length).toBeLessThanOrEqual(160);
});

test("the site is named Ascent, for events and books", () => {
  expect(siteName).toBe("Ascent");
  expect(siteDescription).toBe(
    "Events and books to grow. Meetups, conferences and free books on technology, digital work in health, energy and finance, marketing, sales and startups.",
  );
});
