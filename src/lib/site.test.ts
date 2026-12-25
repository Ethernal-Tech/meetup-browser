import { expect, test } from "vitest";
import { siteDescription } from "./site";

test("the description fits in previews, which cut longer ones", () => {
  expect(siteDescription.length).toBeLessThanOrEqual(160);
});
