import { expect, test, type Page } from "@playwright/test";
import { day, event, serveEvents } from "./support/events";

const events = [
  event("Both fields", { startsAt: day(3), topics: ["ai", "health"] }),
  event("Only health", { startsAt: day(4), topics: ["health"] }),
  event("Only models", { startsAt: day(5), topics: ["ai"] }),
  event("Not sorted", { startsAt: day(6) }),
];

test.beforeEach(({ page }) => serveEvents(page, events, []));

const titles = (page: Page) => page.locator("tbody [data-title]");
const box = (page: Page, name: string) => page.getByRole("checkbox", { name: new RegExp(`^${name} \\d+$`) });
const openTopics = async (page: Page) => {
  await page.getByLabel("Filter and sort Topics").click();
  await expect(page.getByRole("group", { name: "Topic", exact: true })).toBeVisible();
};

test("topics stand in groups", async ({ page }) => {
  await page.goto("./");
  await openTopics(page);
  const menu = page.getByRole("group", { name: "Topic", exact: true });
  for (const [group, one] of [["Technology", "Cybersecurity"], ["Domain", "Green energy"], ["Business", "Sales"]] as const) {
    await expect(menu.getByRole("group", { name: group }).getByRole("checkbox", { name: new RegExp(`^${one} `) })).toBeVisible();
  }
  await menu.getByRole("searchbox", { name: "Find in topic" }).fill("energy");
  await expect(menu.getByRole("group", { name: "Domain" })).toBeVisible();
  await expect(menu.getByRole("group", { name: "Technology" })).toHaveCount(0);
});

test("topics of two groups narrow each other", async ({ page }) => {
  await page.goto("./");
  await openTopics(page);
  await box(page, "Health").check();
  await expect(titles(page)).toHaveText(["Both fields", "Only health"]);
  await box(page, "AI & data").check();
  await expect(titles(page)).toHaveText(["Both fields"]);
});

test("unsorted events join a grouped choice", async ({ page }) => {
  await page.goto("./?topic=health&topic=ai");
  await expect(titles(page)).toHaveText(["Both fields"]);
  await page.getByRole("button", { name: "Include it" }).click();
  await expect(titles(page)).toHaveText(["Both fields", "Not sorted"]);
});

test("what was chosen stands first, above the groups", async ({ page }) => {
  await page.goto("./?topic=networking");
  await openTopics(page);
  const menu = page.getByRole("group", { name: "Topic", exact: true });
  await expect(menu.getByRole("checkbox").first()).toHaveAccessibleName(/^Networking /);
  await expect(box(page, "Networking")).toHaveCount(1);
});
