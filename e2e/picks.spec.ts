// The list of picked events, which stands in the address.
import { expect, test, type Page } from "@playwright/test";
import { day, event, idOf, serveEvents, upcoming } from "./support/events";

// The days of the made-up events are counted in UTC.
test.use({ timezoneId: "UTC" });

const [rust, cloud, old] = ["Rust evening", "Cloud summit", "Old talk"].map(idOf);

const titles = (page: Page) => page.locator("tbody tr a > [data-title]");
const all = ["Rust evening", "Model builders", "Cloud summit", "Security days"];
const count = (page: Page) => page.getByRole("status");
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const chipOf = (page: Page, label: string) => button(page, `Remove ${label}`);
const chips = (page: Page) => page.locator("[data-chip]");
// Next has a hidden alert of its own.
const failure = (page: Page) => page.getByRole("alert").filter({ hasText: "The events could not be loaded." });
const sortByTitle = (page: Page) =>
  page.getByRole("columnheader", { name: "Event" }).getByRole("button", { name: "Event", exact: true }).click();

async function open(page: Page, search: string) {
  await serveEvents(page);
  await page.goto(`./${search}`);
}

/** Answers for the past events in another way than `serveEvents` does. */
const servePast = (page: Page, answer: Parameters<Page["route"]>[1]) => page.route("**/data/past.json", answer);

/** Every time that the past events are asked for. */
function pastAsked(page: Page) {
  const asked: string[] = [];
  page.on("request", (request) => {
    if (request.url().endsWith("/data/past.json")) asked.push(request.url());
  });
  return asked;
}

test("picked events stand in the list", async ({ page }) => {
  await open(page, `?pick=${rust}&pick=${old}`);
  await expect(titles(page)).toHaveText(["Old talk", "Rust evening"]);
  await expect(count(page)).toHaveText("1–2 of 2 picked events");
  await expect(chipOf(page, "AI picks (2)")).toHaveText("AI picks (2)✕");
  await chipOf(page, "AI picks (2)").click();
  await expect(titles(page)).toHaveText(all);
  await expect(count(page)).toBeFocused();
  await expect(page).toHaveURL(/meetup-browser\/$/);
});

test("a filter leaves the picks", async ({ page }) => {
  await open(page, `?pick=${rust}&pick=${cloud}`);
  await expect(titles(page)).toHaveText(["Rust evening", "Cloud summit"]);
  await button(page, "Conferences").click();
  await expect(titles(page)).toHaveText(["Cloud summit", "Security days"]);
  await expect(page).toHaveURL(/\?kind=conference$/);
  await page.goBack();
  await expect(titles(page)).toHaveText(["Rust evening", "Cloud summit"]);
  await sortByTitle(page);
  await expect(titles(page)).toHaveText(["Cloud summit", "Rust evening"]);
  await expect(chipOf(page, "AI picks (2)")).toBeVisible();
  await page.goBack();
  await expect(titles(page)).toHaveText(["Rust evening", "Cloud summit"]);
});

test("picks that are gone", async ({ page }) => {
  await open(page, "?pick=gone");
  await expect(count(page)).toHaveText("No picked events");
  await expect(button(page, "Remove AI picks (4 events)")).toBeVisible();
  // The search does not apply to picks, so it is not what hides them.
  await page.goto("./?pick=gone&text=zzz");
  const nothing = page.getByTestId("no-result");
  await expect(nothing).toContainText("Nothing matches these filters.");
  await expect(nothing).not.toContainText("zzz");
  await button(page, "Remove AI picks (0 events)").click();
  await expect(nothing).toContainText("Nothing matches “zzz” with these filters.");
});

test("past events fail beside the picks", async ({ page }) => {
  await serveEvents(page);
  await servePast(page, (route) => route.fulfill({ status: 500 }));
  await page.goto(`./?pick=${rust}&pick=gone`);
  await expect(titles(page)).toHaveText(["Rust evening"]);
  await expect(failure(page)).toBeVisible();
  await expect(count(page)).toHaveText("1–1 of 1 picked event");
  await expect(button(page, "Show upcoming events")).toHaveCount(0);
});

test("malformed picks alone show the whole list", async ({ page }) => {
  const asked = pastAsked(page);
  await open(page, "?pick=../x");
  await expect(titles(page)).toHaveText(all);
  await expect(count(page)).toHaveText("1–4 of 4 upcoming events");
  await expect(chips(page)).toHaveCount(0);
  expect(asked).toEqual([]);
});

test("upcoming picks do not load the past", async ({ page }) => {
  const asked = pastAsked(page);
  await open(page, `?pick=${cloud}&pick=${rust}`);
  await expect(titles(page)).toHaveText(["Rust evening", "Cloud summit"]);
  await sortByTitle(page);
  await expect(titles(page)).toHaveText(["Cloud summit", "Rust evening"]);
  expect(asked).toEqual([]);
});

test("past picks while they load", async ({ page }) => {
  await serveEvents(page);
  let answer!: () => void;
  const answered = new Promise<void>((resolve) => (answer = resolve));
  await servePast(page, async (route) => {
    await answered;
    await route.fallback();
  });
  await page.goto(`./?pick=${old}`);
  await expect(count(page)).toHaveText("Loading events…");
  await expect(chipOf(page, "AI picks")).toBeVisible();
  await expect(page.getByTestId("no-result")).toHaveCount(0);
  answer();
  await expect(titles(page)).toHaveText(["Old talk"]);
  await expect(chipOf(page, "AI picks (1)")).toBeVisible();
});

test("past picks are tried again", async ({ page }) => {
  await serveEvents(page);
  await servePast(page, (route) => route.fulfill({ status: 500 }));
  await page.goto(`./?pick=${old}`);
  await expect(failure(page)).toBeVisible();
  await expect(button(page, "Show upcoming events")).toHaveCount(0);
  await expect(page.getByTestId("no-result")).toHaveCount(0);
  await page.unroute("**/data/past.json");
  await serveEvents(page);
  await button(page, "Try again").click();
  await expect(titles(page)).toHaveText(["Old talk"]);
});

test("picks in an old past address", async ({ page }) => {
  await serveEvents(page);
  await servePast(page, (route) => route.fulfill({ status: 500 }));
  await page.goto(`./?past=1&pick=${rust}&pick=${old}`);
  await expect(titles(page)).toHaveText(["Rust evening"]);
  await expect(failure(page)).toBeVisible();
  await expect(chips(page)).toHaveText(["AI picks (1)✕"]);
  await expect(button(page, "Show past events")).toHaveCount(0);
  await expect(button(page, "Show upcoming events")).toHaveCount(0);
});

test("the view shows no filter notices", async ({ page }) => {
  // Each of these would bring its notice to the whole list.
  await serveEvents(page, [...upcoming, event("Unsorted talk", { country: "RS" })]);
  for (const days of ["", `&to=${day(-10)}`, `&from=${day(20)}&to=${day(10)}`]) {
    await page.goto(`./?pick=${rust}&topic=ai&where=region${days}`);
    await expect(titles(page)).toHaveText(["Rust evening"]);
    await expect(page.getByText("with no topic yet")).toHaveCount(0);
    await expect(page.getByText("Serbia & region is Serbia")).toHaveCount(0);
    await expect(page.getByText("These days are over.")).toHaveCount(0);
    await expect(page.getByText("is before")).toHaveCount(0);
    await expect(button(page, "Show past events")).toHaveCount(0);
  }
});

test("the caption of picked events", async ({ page }) => {
  await open(page, `?pick=${old}&pick=${rust}`);
  await expect(page.locator("caption")).toHaveText("Picked events");
});

test("back after typing in the view", async ({ page }) => {
  await open(page, `?pick=${rust}&text=x`);
  await expect(titles(page)).toHaveText(["Rust evening"]);
  const search = page.getByRole("searchbox", { name: "Search events" });
  await search.press("End");
  await search.pressSequentially("yz");
  await expect(page).toHaveURL(/\?text=xyz$/);
  await page.goBack();
  await expect(page).toHaveURL(new RegExp(`\\?pick=${rust}&text=x$`));
  await expect(titles(page)).toHaveText(["Rust evening"]);
  await expect(search).toHaveValue("x");
});

test("leaving the view brings the filters back", async ({ page }) => {
  await open(page, `?pick=${rust}&country=DE`);
  await expect(titles(page)).toHaveText(["Rust evening"]);
  await expect(chipOf(page, "Place: Germany")).toHaveCount(0);
  await chipOf(page, "AI picks (1)").click();
  await expect(chipOf(page, "Place: Germany")).toBeVisible();
  await expect(titles(page)).toHaveText(["Cloud summit"]);
});

test("a change after back keeps the picks", async ({ page }) => {
  await open(page, `?pick=${rust}&pick=${cloud}`);
  await expect(titles(page)).toHaveText(["Rust evening", "Cloud summit"]);
  await button(page, "Conferences").click();
  await expect(page).toHaveURL(/\?kind=conference$/);
  await page.goBack();
  await expect(titles(page)).toHaveText(["Rust evening", "Cloud summit"]);
  await sortByTitle(page);
  await expect(page).toHaveURL(new RegExp(`\\?sort=title&pick=${rust}&pick=${cloud}$`));
  await expect(titles(page)).toHaveText(["Cloud summit", "Rust evening"]);
});
