import { expect, test, type Page } from "@playwright/test";
import { book, bookIdOf, readAt, serveBooks, shelf } from "./support/books";
import { serveEvents } from "./support/events";

// The days are counted in UTC.
test.use({ timezoneId: "UTC" });

/** The titles of the listed books, in their order. */
const titles = (page: Page) => page.locator("[data-book] h2 [data-title]");
const byRating = ["Data structures", "Selling software", "Machine learning basics"];
const card = (page: Page, title: string) => page.getByRole("article", { name: title });
const count = (page: Page) => page.getByRole("status");
const box = (page: Page, name: string) => page.getByRole("checkbox", { name, exact: true });
const chipOf = (page: Page, label: string) => page.getByRole("button", { name: `Remove ${label}`, exact: true });
const tabs = (page: Page) => page.getByRole("banner").getByRole("navigation");
const tab = (page: Page, name: string) => tabs(page).getByRole("link", { name, exact: true });
const eventTitles = (page: Page) => page.locator("tbody tr a > [data-title]");
const allEvents = ["Rust evening", "Model builders", "Cloud summit", "Security days"];
const extraOf = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

async function open(page: Page, search = "", books = shelf) {
  await serveBooks(page, books);
  await page.goto(`./library/${search}`);
  await expect(count(page)).toContainText("book");
}

test("finds a book", async ({ page }) => {
  await open(page);
  await expect(page).toHaveTitle("Free books | Ascent");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Free books");
  await expect(titles(page)).toHaveText(byRating);
  await expect(count(page)).toHaveText("1–3 of 3 books");
  expect(readAt.startsWith("2026-12-20")).toBe(true);
  await expect(page.getByText("Updated 20 Dec 2026")).toBeVisible();

  const first = card(page, "Data structures");
  for (const words of [
    "Ana Petrović, John Smith",
    "2021",
    "Software engineering",
    "CC BY-SA",
    "4.5 of 5, 8 reviews",
    "Lists, trees and graphs, with exercises.",
    "From Open Textbook Library, also in Free Programming Books",
  ]) {
    await expect(first).toContainText(words);
  }
  await expect(card(page, "Machine learning basics")).toContainText("Licence not stated");
  await expect(card(page, "Selling software")).toContainText("3.8 of 5, 1 review");
  // Stars beside the number, filled as far as the rating goes, and none where there is no rating.
  for (const [name, width] of [["Data structures", "90%"], ["Selling software", "76%"]]) {
    const stars = card(page, name!).locator("[data-stars]");
    await expect(stars).toHaveAttribute("aria-hidden", "true");
    await expect(stars.locator("[data-filled]")).toHaveAttribute("style", `width: ${width};`);
    const [all, filled] = await Promise.all([stars.boundingBox(), stars.locator("[data-filled]").boundingBox()]);
    expect(filled!.width / all!.width).toBeCloseTo(parseFloat(width!) / 100, 2);
  }
  await expect(card(page, "Machine learning basics").locator("[data-stars], svg")).toHaveCount(0);

  const title = first.getByRole("heading").getByRole("link");
  await expect(title).toHaveAttribute("href", "https://open.umn.edu/opentextbooks/textbooks/1");
  // Without a page, its first link.
  await expect(card(page, "Selling software").getByRole("heading").getByRole("link")).toHaveAttribute(
    "href",
    "https://example.com/selling-software",
  );
  for (const [name, url] of [
    ["PDF", "https://example.com/data-structures.pdf"],
    ["eBook", "https://example.com/data-structures.epub"],
    ["Read online", "https://example.com/data-structures"],
  ]) {
    await expect(first.getByRole("link", { name })).toHaveAttribute("href", url!);
  }
  await expect(first.getByRole("link", { name: "Report this book" })).toHaveAttribute(
    "href",
    `https://github.com/Ethernal-Tech/meetup-browser/issues/new?title=Book%3A%20${bookIdOf("Data structures")}`,
  );
  for (const link of await first.getByRole("link").all()) {
    await expect(link).toHaveAttribute("rel", "noopener noreferrer");
  }

  // Only the topics that some book has, in their groups.
  await expect(page.getByRole("group", { name: "Technology" }).getByRole("checkbox")).toHaveCount(2);
  await expect(page.getByRole("group", { name: "Business" }).getByRole("checkbox")).toHaveCount(1);
  await expect(page.getByRole("group", { name: "Domain" })).toHaveCount(0);

  await box(page, "AI & data").check();
  await expect(titles(page)).toHaveText(["Machine learning basics"]);
  await expect(page).toHaveURL(/\/library\/\?topic=ai$/);
  await expect(count(page)).toHaveText("1–1 of 1 book");
  await page.goBack();
  await expect(titles(page)).toHaveText(byRating);
  await expect(box(page, "AI & data")).not.toBeChecked();

  // The credits.
  const sources = page.getByRole("region", { name: "Sources" });
  // In the footer, closed until asked for.
  await expect(page.getByRole("contentinfo").getByRole("region", { name: "Sources" })).toBeVisible();
  await expect(sources.getByRole("link")).toHaveCount(0);
  await sources.getByRole("heading", { name: "Sources" }).click();
  for (const name of ["Open Textbook Library", "OpenStax", "Free Programming Books"]) {
    await expect(sources.getByRole("link", { name })).toBeVisible();
  }
  await expect(sources.getByRole("link", { name: "CC BY 4.0 licence" })).toHaveCount(2);
  await expect(sources).toContainText("No book is kept on this site.");
  await expect(page.getByRole("contentinfo")).toContainText("books");
});

test("searches, sorts and filters by format, and the address holds the choices", async ({ page }) => {
  await open(page);
  await page.getByRole("searchbox", { name: "Search books" }).pressSequentially("petrovic");
  await expect(titles(page)).toHaveText(["Data structures"]);
  // The whole word is one step back.
  await page.goBack();
  await expect(titles(page)).toHaveText(byRating);
  await expect(page.getByRole("searchbox", { name: "Search books" })).toHaveValue("");

  await page.getByRole("combobox", { name: "Sort by" }).selectOption({ label: "Newest first" });
  await expect(titles(page)).toHaveText(["Machine learning basics", "Data structures", "Selling software"]);
  await box(page, "PDF").check();
  await expect(titles(page)).toHaveText(["Machine learning basics", "Data structures"]);
  await expect(page).toHaveURL(/\/library\/\?format=pdf&sort=year$/);
  await page.reload();
  await expect(titles(page)).toHaveText(["Machine learning basics", "Data structures"]);
  await expect(box(page, "PDF")).toBeChecked();

  await chipOf(page, "Format: PDF").click();
  await expect(count(page)).toBeFocused();
  await expect(titles(page)).toHaveCount(3);
});

test("a search with no result offers to clear the filters", async ({ page }) => {
  await open(page, "?text=nothing-like-this&topic=ai&sort=title");
  await expect(count(page)).toHaveText("No books match");
  // One way to clear them all, and each chip takes its own off.
  await expect(chipOf(page, "Topic: AI & data")).toBeVisible();
  await expect(page.getByRole("button", { name: "Clear all filters" })).toHaveCount(0);
  await page.getByRole("button", { name: "Clear the filters" }).click();
  await expect(count(page)).toBeFocused();
  await expect(titles(page)).toHaveText(["Data structures", "Machine learning basics", "Selling software"]);
  await expect(page).toHaveURL(/\/library\/\?sort=title$/);
});

test("shows 25 books a page", async ({ page }) => {
  const many = Array.from({ length: 60 }, (_, i) => book(`Book ${String(i + 1).padStart(2, "0")}`));
  await open(page, "", many);
  await expect(titles(page)).toHaveCount(25);
  await expect(count(page)).toHaveText("1–25 of 60 books");
  await page.getByRole("button", { name: "Next" }).click();
  await expect(count(page)).toHaveText("26–50 of 60 books");
  await expect(page).toHaveURL(/\?page=2$/);
  await expect(count(page)).toBeInViewport();
  await page.getByRole("button", { name: "Last" }).click();
  await expect(titles(page)).toHaveCount(10);
  await page.goBack();
  await expect(count(page)).toHaveText("26–50 of 60 books");
  // A change of what is listed starts from the first page.
  await page.getByRole("combobox", { name: "Sort by" }).selectOption({ label: "Title (A–Z)" });
  await expect(count(page)).toHaveText("1–25 of 60 books");
});

test("says why there are no books", async ({ page }) => {
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(String(error)));
  let answer: { status?: number; body?: string } = { status: 404 };
  await page.route("**/data/books.json", (route) => route.fulfill({ ...answer }));
  await page.goto("./library/");
  await expect(page.getByText("The books are not here yet.")).toBeVisible();

  const failed = page.getByRole("alert").filter({ hasText: "The books could not be loaded." });
  const good = shelf[0]!;
  for (const [status, body] of [
    [500, ""],
    [200, "<!doctype html>"],
    [200, "null"],
    [200, "[]"],
    [200, "{}"],
    [200, JSON.stringify({ readAt, books: {} })],
    [200, JSON.stringify({ readAt: "soon", books: [] })],
    [200, JSON.stringify({ readAt, books: [null] })],
    [200, JSON.stringify({ readAt, books: [{ ...good, source: "constructor" }] })],
    [200, JSON.stringify({ readAt, books: [{ ...good, links: [null] }] })],
    [200, JSON.stringify({ readAt, books: [{ ...good, authors: [{}] }] })],
  ] as const) {
    answer = { status, body };
    await page.goto("./library/");
    await expect(failed, `${status} ${body}`).toBeVisible();
  }

  answer = { status: 200, body: JSON.stringify({ readAt, books: shelf }) };
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(titles(page)).toHaveText(byRating);
  expect(problems).toEqual([]);
});

test("shows words of others as text", async ({ page }) => {
  const hostile = '<img src=x onerror="window.pwned=1">';
  const script = "javascript:window.pwned=1";
  await open(page, "", [
    book(hostile, {
      authors: [hostile],
      licence: hostile,
      description: hostile,
      links: [
        { kind: "pdf", url: script },
        { kind: "online", url: "https://example.com/safe" },
      ],
      page: script,
    }),
    book("Only a script", { links: [{ kind: "online", url: script }], topics: ["sales"] }),
  ]);
  await expect(titles(page)).toHaveText([hostile]);
  await expect(count(page)).toHaveText("1–1 of 1 book");
  await expect(card(page, hostile)).toContainText(hostile);
  await expect(card(page, hostile).getByRole("link", { name: "PDF" })).toHaveCount(0);
  await expect(card(page, hostile).getByRole("heading").getByRole("link")).toHaveAttribute(
    "href",
    "https://example.com/safe",
  );
  for (const link of await page.getByRole("link").all()) {
    expect(await link.getAttribute("href")).not.toMatch(/^javascript:/i);
  }
  // A topic of a book that is not listed is not offered.
  await expect(page.getByRole("group", { name: "Business" })).toHaveCount(0);
  await expect(page.locator("main img")).toHaveCount(0);
  expect(await page.evaluate(() => "pwned" in window)).toBe(false);
});

test("switches between events and books", async ({ page }) => {
  await serveEvents(page);
  await serveBooks(page);
  await page.goto("./?topic=ai&text=model");
  await expect(eventTitles(page)).toHaveText(["Model builders"]);
  await expect(page.getByRole("banner")).toContainText("Ascent");
  await expect(tab(page, "Events")).toHaveAttribute("aria-current", "page");
  await expect(tab(page, "Library")).not.toHaveAttribute("aria-current");
  // Kept by the page while it is not loaded anew.
  await page.evaluate(() => Object.assign(window, { sameDocument: true }));

  await tab(page, "Library").click();
  await expect(titles(page)).toHaveText(byRating);
  await expect(page).toHaveURL(/\/library\/$/);
  await expect(tab(page, "Library")).toHaveAttribute("aria-current", "page");
  await expect(tab(page, "Events")).not.toHaveAttribute("aria-current");
  await expect(page.getByRole("banner")).toContainText("Ascent");
  await expect(page.getByRole("searchbox", { name: "Search books" })).toHaveValue("");

  await box(page, "AI & data").check();
  await expect(titles(page)).toHaveText(["Machine learning basics"]);
  await tab(page, "Events").click();
  await expect(eventTitles(page)).toHaveText(allEvents);
  await expect(page).toHaveURL(/meetup-browser\/$/);
  await expect(page.getByRole("button", { name: "Ask AI", exact: true })).toBeVisible();

  await page.goBack();
  await expect(titles(page)).toHaveText(["Machine learning basics"]);
  await expect(box(page, "AI & data")).toBeChecked();
  await page.goBack();
  await expect(titles(page)).toHaveText(byRating);
  await page.goBack();
  await expect(eventTitles(page)).toHaveText(["Model builders"]);
  await expect(page.getByRole("searchbox", { name: "Search events" })).toHaveValue("model");
  await page.goForward();
  await expect(titles(page)).toHaveText(byRating);
  expect(await page.evaluate(() => "sameDocument" in window)).toBe(true);
});

test("the tab of the open page keeps its choices", async ({ page }) => {
  await serveEvents(page);
  await serveBooks(page);
  for (const [address, name, listed] of [
    ["./?topic=ai", "Events", () => eventTitles(page)],
    ["./library/?topic=ai", "Library", () => titles(page)],
  ] as const) {
    await page.goto(address);
    await expect(listed().first()).toBeVisible();
    const before = await listed().allTextContents();
    const url = page.url();
    await tab(page, name).click();
    // What is listed and what the address says stay together.
    await page.waitForTimeout(500);
    expect(page.url()).toBe(url);
    await expect(listed()).toHaveText(before);
  }
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`fits a phone, ${colorScheme}`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ colorScheme });
    const problems: string[] = [];
    page.on("pageerror", (error) => problems.push(String(error)));
    page.on("console", (message) => {
      if (message.type() === "error") problems.push(message.text());
    });
    const long = "Internationalisation".repeat(3);
    await open(page, "?topic=software", [
      ...shelf,
      book(long, { authors: [long], licence: long, description: long, alsoIn: ["openstax", "fpb"] }),
    ]);
    await expect(titles(page)).toHaveCount(3);
    expect(await extraOf(page)).toBe(0);
    // The tabs have a line of their own, under the name of the site.
    const name = (await page.getByRole("banner").getByText("Ascent").boundingBox())!;
    expect((await tab(page, "Library").boundingBox())!.y).toBeGreaterThanOrEqual(name.y + name.height);
    // The filters wait behind a button, so that the books start high.
    await expect(box(page, "PDF")).toBeHidden();
    const button = page.getByRole("button", { name: /^Filters/ });
    await expect(button).toHaveText(/Filters \(1\)/);
    await button.click();
    await expect(button).toHaveAttribute("aria-expanded", "true");
    await box(page, "PDF").check();
    await expect(titles(page)).toHaveCount(2);
    expect(await extraOf(page)).toBe(0);
    await page.getByRole("button", { name: "Show 2 books" }).click();
    await expect(box(page, "PDF")).toBeHidden();
    await expect(count(page)).toBeFocused();
    expect(problems).toEqual([]);
  });
}

test("the tabs add no height to the header of a wide screen", async ({ page }) => {
  await serveBooks(page);
  for (const width of [640, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("./library/");
    await expect(tab(page, "Library")).toBeVisible();
    // The padding and the theme field, as before there were tabs, and the line under it.
    expect((await page.getByRole("banner").boundingBox())!.height).toBeLessThanOrEqual(65);
    expect(await extraOf(page)).toBe(0);
  }
});
