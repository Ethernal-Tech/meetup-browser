import { expect, test, type Page } from "@playwright/test";
import { day, event, serveEvents, upcoming } from "./support/events";

// The days of the made-up events are counted in UTC.
test.use({ timezoneId: "UTC" });

/** The titles of the listed events, in their order. */
const titles = (page: Page) => page.locator("tbody tr a > [data-title]");
const all = ["Rust evening", "Model builders", "Cloud summit", "Security days"];

async function open(page: Page, search = "") {
  await serveEvents(page);
  await page.goto(`./${search}`);
  await expect(page.getByRole("table")).toBeVisible();
}

const menu = (page: Page, column: string) => page.getByLabel(`Filter and sort ${column}`, { exact: true }).click();
const box = (page: Page, group: string, value: string) => page.getByRole("group", { name: group }).getByLabel(value);
const chipOf = (page: Page, label: string) => page.getByRole("button", { name: `Remove ${label}`, exact: true });
const count = (page: Page) => page.getByRole("status");
const link = "tbody tr a:has([data-title])";
/** The button that opens one group of the panel. It says what is chosen in it, after the name. */
const section = (page: Page, name: string) =>
  page.locator("#filters").getByRole("button", { name: new RegExp(`^${name}\\b`) });

/** Opens the menu of a column and ticks one value of one of its groups. */
async function choose(page: Page, column: string, group: string, value: string) {
  await menu(page, column);
  await box(page, group, value).check();
}

test("lists what is to come, the soonest first, and hides what belongs to no topic", async ({ page }) => {
  await open(page);
  await expect(titles(page)).toHaveText(all);
  await expect(page.getByRole("status")).toHaveText("1–4 of 4 upcoming events");
  const first = page.locator(link).first();
  await expect(first).toHaveAttribute("href", "https://example.com/rust-evening");
  await expect(first).toHaveAttribute("rel", "noopener noreferrer");
});

for (const [column, group, value, expected] of [
  ["Topics", "Topic", "AI & data", ["Model builders", "Cloud summit"]],
  ["Format", "Format", "In person", ["Rust evening", "Security days"]],
  ["Place", "Country", "Germany", ["Cloud summit"]],
  ["Event", "Language", "Serbian", ["Rust evening"]],
  ["Price", "Price", "Free", ["Rust evening"]],
  ["Source", "Event page on", "Luma", ["Model builders"]],
  ["Source", "Source", "developers.events", ["Cloud summit"]],
] as const) {
  test(`filters by ${group.toLowerCase()} from a column header, and the address says so`, async ({ page }) => {
    await open(page);
    await choose(page, column, group, value);
    await expect(titles(page)).toHaveText([...expected]);
    const address = page.url();
    await page.goto(address);
    await expect(titles(page)).toHaveText([...expected]);
  });
}

test("filters from a column header", async ({ page }) => {
  await open(page);
  await choose(page, "Topics", "Topic", "Cybersecurity");
  await expect(titles(page)).toHaveText(["Security days"]);
  await expect(page).toHaveURL(/\?topic=security$/);
  // The menu stays open, so that more can be chosen.
  await box(page, "Topic", "Software engineering").check();
  await expect(titles(page)).toHaveText(["Rust evening", "Security days"]);
  // What matches nothing is offered too.
  await expect(box(page, "Topic", "Sales")).toBeVisible();
});

test("an old address with a city and an organizer still filters, and says so", async ({ page }) => {
  await open(page, "?city=Ni%C5%A1&organizer=Rustaceans");
  await expect(titles(page)).toHaveText(["Rust evening"]);
  await expect(chipOf(page, "Organizer: Rustaceans")).toBeVisible();
  await chipOf(page, "City: Niš").click();
  await expect(chipOf(page, "Organizer: Rustaceans")).toBeFocused();
});

test("two values of one filter add up, and a filter is taken off again", async ({ page }) => {
  await open(page);
  await choose(page, "Place", "Country", "Germany");
  await box(page, "Country", "Japan").check();
  await expect(titles(page)).toHaveText(["Cloud summit", "Security days"]);
  await chipOf(page, "Place: Germany").click();
  await expect(titles(page)).toHaveText(["Security days"]);
  await page.getByRole("button", { name: "Clear all filters" }).click();
  await expect(titles(page)).toHaveText(all);
  await expect(page).toHaveURL(/meetup-browser\/$/);
});

test("tabs, search and quick choices of place and time", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Conferences" }).click();
  await expect(titles(page)).toHaveText(["Cloud summit", "Security days"]);
  await page.getByRole("button", { name: "All", exact: true }).click();

  await page.getByRole("searchbox", { name: "Search events" }).fill("ber");
  await expect(titles(page)).toHaveText(["Cloud summit"]);
  await page.getByRole("searchbox", { name: "Search events" }).fill("");

  for (const [name, expected] of [
    ["Serbia & region", ["Rust evening"]],
    ["Next 30 days", ["Rust evening", "Model builders"]],
  ] as const) {
    await page.getByRole("button", { name, exact: true }).click();
    await expect(titles(page)).toHaveText([...expected]);
    await page.getByRole("button", { name, exact: true }).click();
  }

  await menu(page, "Place");
  for (const [name, expected] of [
    ["Online or hybrid", ["Model builders", "Cloud summit"]],
    ["Europe", ["Rust evening", "Cloud summit"]],
  ] as const) {
    await box(page, "Quick places", name).check();
    await expect(titles(page)).toHaveText([...expected]);
    await box(page, "Quick places", name).uncheck();
  }

  await menu(page, "When");
  await page.getByRole("button", { name: "Next 7 days", exact: true }).click();
  await expect(titles(page)).toHaveText(["Rust evening"]);
  await page.getByLabel("From", { exact: true }).fill(day(40));
  await page.getByLabel("To", { exact: true }).fill(day(60));
  await expect(titles(page)).toHaveText(["Cloud summit"]);
});

test("shows nothing, and says how to get back", async ({ page }) => {
  await serveEvents(page);
  await page.goto("./?text=nothing-like-this&topic=ai");
  await expect(count(page)).toHaveText("No upcoming events");
  await expect(page.getByText("Nothing matches “nothing-like-this” with these filters.")).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "Event" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Remove Topic: AI & data (0 events)" })).toBeVisible();
  await page.getByRole("button", { name: "Remove Search: “nothing-like-this” (2 events)" }).click();
  await expect(titles(page)).toHaveText(["Model builders", "Cloud summit"]);
  await expect(count(page)).toBeFocused();
});

test("shows past events when asked", async ({ page }) => {
  await open(page);
  await menu(page, "When");
  await page.getByRole("radio", { name: "Past" }).check();
  await expect(titles(page)).toHaveText(["Old talk"]);
  await expect(page).toHaveURL(/\?past=1$/);
});

test("sorts by a click on a column, and turns round on the next", async ({ page }) => {
  await open(page);
  const header = page.getByRole("columnheader", { name: "Event" });
  await header.getByRole("button", { name: "Event", exact: true }).click();
  await expect(header).toHaveAttribute("aria-sort", "ascending");
  await expect(titles(page)).toHaveText(["Cloud summit", "Model builders", "Rust evening", "Security days"]);
  await header.getByRole("button", { name: "Event", exact: true }).click();
  await expect(header).toHaveAttribute("aria-sort", "descending");
  await expect(titles(page)).toHaveText(["Security days", "Rust evening", "Model builders", "Cloud summit"]);
  await expect(page).toHaveURL(/sort=title&dir=desc/);
  // Each column can sort.
  for (const name of ["When", "Type", "Topics", "Format", "Place", "Source", "Price"]) {
    await page.getByRole("columnheader", { name }).getByRole("button", { name, exact: true }).click();
    await expect(page.getByRole("columnheader", { name })).toHaveAttribute("aria-sort", "ascending");
    await expect(titles(page)).toHaveCount(4);
  }
});

test("goes through pages, and back", async ({ page }) => {
  const many = Array.from({ length: 60 }, (_, i) => event(`Talk ${String(i + 1).padStart(2, "0")}`, { startsAt: day(i + 1) }));
  await serveEvents(page, many, []);
  await page.goto("./");
  await expect(titles(page)).toHaveCount(25);
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(titles(page).first()).toHaveText("Talk 26");
  await expect(page).toHaveURL(/\?page=2$/);
  await page.getByRole("button", { name: "Last" }).click();
  await expect(titles(page)).toHaveCount(10);
  await page.goBack();
  await expect(titles(page).first()).toHaveText("Talk 26");
  await page.getByLabel("Per page").selectOption("100");
  await expect(titles(page)).toHaveCount(60);
  await expect(page).toHaveURL(/\?size=100$/);
});

test("on a phone events are cards, sorted and filtered all the same", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await serveEvents(page);
  await page.goto("./");
  await expect(titles(page)).toHaveText(all);
  await expect(page.getByRole("columnheader", { name: "Event" })).toBeHidden();
  await page.getByLabel("Sort by").selectOption("title:asc");
  await expect(titles(page).first()).toHaveText("Cloud summit");
  await page.getByRole("button", { name: "Filters" }).click();
  await section(page, "Place").click();
  await box(page, "Country", "Japan").check();
  await expect(titles(page)).toHaveText(["Security days"]);
  const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  // Names the culprits when something sticks out.
  const culprits = await page.evaluate(() =>
    [...document.querySelectorAll("body *")]
      .filter((element) => element.getBoundingClientRect().right > document.documentElement.clientWidth + 0.5)
      .map((element) => `${element.tagName} ${element.className} ${Math.round(element.getBoundingClientRect().right)}`)
      .slice(0, 8),
  );
  expect({ extra, culprits }).toEqual({ extra: 0, culprits: [] });
});

test("texts of an event are only text, and an address cannot run a script", async ({ page }) => {
  const hostile = '<img src=x onerror="window.pwned=1">';
  await serveEvents(page, [event(hostile, { url: "javascript:window.pwned=1", organizer: hostile, city: hostile })], []);
  await page.goto("./");
  await expect(titles(page)).toHaveText([hostile]);
  await expect(page.locator(link)).not.toHaveAttribute("href");
  await titles(page).click();
  expect(await page.evaluate(() => "pwned" in window)).toBe(false);
  await expect(page.locator("tbody img")).toHaveCount(0);
});

test("says when the events cannot be loaded, and tries again", async ({ page }) => {
  await page.route("**/data/events.json", (route) => route.fulfill({ status: 500 }));
  await page.goto("./");
  // Next has a hidden alert of its own.
  await expect(page.getByRole("alert").filter({ hasText: "The events could not be loaded." })).toBeVisible();
  await page.unroute("**/data/events.json");
  await serveEvents(page, upcoming);
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(titles(page)).toHaveText(all);
});

test("credits the sources", async ({ page }) => {
  await open(page);
  const sources = page.getByRole("region", { name: "Sources" });
  // In the footer, closed until asked for.
  await expect(page.getByRole("contentinfo").getByRole("region", { name: "Sources" })).toBeVisible();
  await expect(sources.getByRole("link")).toHaveCount(0);
  await sources.getByRole("heading", { name: "Sources" }).click();
  await expect(sources.getByRole("link", { name: "developers.events" })).toBeVisible();
  await expect(sources.getByRole("link", { name: "CC BY-NC 4.0 licence" })).toBeVisible();
  // Our own list is no one to thank.
  await expect(sources.getByRole("link", { name: "Our own list" })).toHaveCount(0);
});

for (const width of [768, 1024, 1100, 1279, 1280, 1440]) {
  test(`nothing sticks out at ${width} px, with long words in every column`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    const long = "Internationalisation".repeat(2);
    await serveEvents(page, [
      event(long, { organizer: long, city: long, country: "BA", topics: ["startups", "leadership", "cloud"], format: "in-person", price: "paid", sourceId: "linux-foundation", alsoIn: ["developers-events", "confs-tech"] }),
    ], []);
    await page.goto("./");
    await expect(titles(page)).toHaveCount(1);
    const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(extra).toBe(0);
    // A column is never so narrow that its name breaks in two.
    if (width >= 1280) {
      for (const header of await page.locator("thead button").all()) {
        expect((await header.boundingBox())!.height).toBeLessThan(50);
      }
    }
  });
}

test("an address with odd values does not break the page", async ({ page }) => {
  await serveEvents(page);
  const long = encodeURIComponent("<img src=x onerror=alert(1)>".repeat(8).slice(0, 200));
  await page.goto(`./?format=constructor&price=__proto__&topic=toString&topic=${long}&source=${long}`);
  await expect(chipOf(page, "Format: constructor")).toBeVisible();
  await expect(page.locator("search img, main img")).toHaveCount(0);
  const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(extra).toBe(0);
  await page.getByRole("button", { name: "Clear all filters" }).first().click();
  await expect(titles(page)).toHaveText(all);
});

test("says how many unsorted events a topic hides, and shows them when asked", async ({ page }) => {
  await open(page);
  await choose(page, "Topics", "Topic", "AI & data");
  await expect(titles(page)).toHaveCount(2);
  await expect(page.getByText("1 event with no topic yet is hidden")).toBeHidden();
  await serveEvents(page, [...upcoming, event("Unsorted talk")]);
  await page.reload();
  await expect(page.getByText("1 event with no topic yet is hidden")).toBeVisible();
  await page.getByRole("button", { name: "Include it" }).click();
  await expect(count(page)).toBeFocused();
  await expect(titles(page)).toHaveText(["Model builders", "Unsorted talk", "Cloud summit"]);
});

test("every choice can be seen and taken off with the filters closed on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await serveEvents(page);
  await page.goto("./?where=europe&when=month&past=0");
  await expect(page.getByRole("button", { name: "Filters (2)" })).toBeVisible();
  await chipOf(page, "Place: Europe").click();
  await expect(chipOf(page, "When: Next 30 days")).toBeFocused();
  await chipOf(page, "When: Next 30 days").click();
  await expect(count(page)).toBeFocused();
});

test("past events keep the filters in place while they load", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await serveEvents(page);
  let answer!: () => void;
  const answered = new Promise<void>((resolve) => (answer = resolve));
  await page.route("**/data/past.json", async (route) => {
    await answered;
    await route.fulfill({ status: 500 });
  });
  await page.goto("./");
  await page.getByRole("button", { name: "Filters" }).click();
  await section(page, "When").click();
  await page.getByRole("radio", { name: "Past" }).check();
  await expect(page.getByRole("status")).toHaveText("Loading events…");
  await expect(page.getByRole("radio", { name: "Past" })).toBeVisible();
  answer();
  await page.getByRole("button", { name: "Show upcoming events" }).click();
  await expect(titles(page)).toHaveText(all);
});

for (const width of [1280, 1440]) {
  test(`filter menus stay on the screen at ${width} px, and a click elsewhere closes them`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await serveEvents(page);
    await page.goto("./");
    const summaries = page.locator("thead summary");
    await expect(summaries).toHaveCount(7);
    for (const summary of await summaries.all()) {
      await summary.press("Enter");
      const found = (await page.locator("details[open] .menu").boundingBox())!;
      expect(found.x).toBeGreaterThanOrEqual(0);
      expect(found.x + found.width).toBeLessThanOrEqual(width);
    }
    await page.getByRole("heading", { level: 1 }).click();
    await expect(page.locator("details[open]")).toHaveCount(0);
  });
}

test("says what an event is, where its link goes and that it is on now", async ({ page }) => {
  await serveEvents(page, [
    event("Long hackathon", { startsAt: day(-3), endsAt: day(3), description: "Build things together.", organizer: "AI Guild", provider: "Luma", language: "sr" }),
  ], []);
  await page.goto("./");
  const row = page.locator("tbody tr");
  await expect(row).toContainText("Build things together.");
  await expect(row).toContainText("AI Guild · Serbian", { useInnerText: true });
  await expect(row).toContainText("On now");
  await expect(page.locator(link)).toHaveAccessibleName("Long hackathon (opens in a new tab)");
  // No event says a price, so there is no column of dashes.
  await expect(page.getByRole("columnheader", { name: "Price" })).toHaveCount(0);
  await expect(page.getByText("Times are in your zone")).toBeHidden();
});

test("sorts by language from the menu of the events, on a wide screen too", async ({ page }) => {
  await open(page);
  await menu(page, "Event");
  await page.getByRole("group", { name: "Sort by language" }).getByRole("button", { name: "A–Z" }).click();
  await expect(titles(page)).toHaveText(["Model builders", "Cloud summit", "Rust evening", "Security days"]);
  await expect(page).toHaveURL(/sort=language/);
});

test("two quick places add up, and each is taken off on its own", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Serbia & region", exact: true }).click();
  await menu(page, "Place");
  await box(page, "Quick places", "Online or hybrid").check();
  await expect(titles(page)).toHaveText(["Rust evening", "Model builders", "Cloud summit"]);
  // Online events are listed now, so nothing says that they are not.
  await expect(page.getByText("Serbia & region is Serbia")).toBeHidden();
  await chipOf(page, "Place: Serbia & region").click();
  await expect(titles(page)).toHaveText(["Model builders", "Cloud summit"]);
  await expect(page).toHaveURL(/\?where=online$/);
});

test("says nothing of events without a country when they are asked for", async ({ page }) => {
  await open(page, "?where=region&country=-");
  await expect(chipOf(page, "Place: Serbia & region")).toBeVisible();
  await expect(page.getByText("Serbia & region is Serbia")).toBeHidden();
});

test("says which countries the region is", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Serbia & region", exact: true }).click();
  await expect(page.getByText("Serbia & region is Serbia, Bosnia & Herzegovina")).toBeVisible();
});

test("a day typed over is still one step back", async ({ page }) => {
  await open(page);
  await menu(page, "When");
  await page.getByLabel("From", { exact: true }).fill(day(10));
  await page.getByLabel("From", { exact: true }).fill(day(40));
  await page.goBack();
  await expect(page).toHaveURL(/meetup-browser\/$/);
  await expect(titles(page)).toHaveText(all);
});

test("a digit too many in a year does not break the page", async ({ page }) => {
  await open(page);
  await menu(page, "When");
  await page.getByLabel("From", { exact: true }).fill("20267-01-01");
  await expect(page.getByRole("button", { name: "Remove From: 20267-01-01", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Clear all filters" }).click();
  await expect(titles(page)).toHaveText(all);
});

const extraOf = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test("the table starts high", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page);
  expect((await page.locator("tbody tr").first().boundingBox())!.y).toBeLessThan(400);
  await expect(page.getByLabel("Sort by")).toBeHidden();
});

test("the count is on the screen when the panel closes over a long list", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const many = Array.from({ length: 40 }, (_, i) => event(`Talk ${i}`, { startsAt: day(i + 1), topics: ["ai"] }));
  await serveEvents(page, many, []);
  await page.goto("./");
  const button = page.getByRole("button", { name: /^Filters/ });
  for (const name of ["Show 40 events", "Clear"]) {
    await button.click();
    await page.getByRole("button", { name, exact: true }).click();
    await expect(count(page)).toBeFocused();
    await expect(count(page)).toBeInViewport();
  }
});

test("the panel on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  // "Clear all filters" has the word too.
  const button = page.getByRole("button", { name: /^Filters/ });
  await button.click();
  await expect(button).toHaveAttribute("aria-expanded", "true");
  await expect(page.locator("#filters").getByRole("heading")).toHaveText(
    ["When", "Event", "Topics", "Format", "Place", "Source", "Price"],
  );
  await section(page, "Topics").click();
  await box(page, "Topic", "AI & data").check();
  expect(await extraOf(page)).toBe(0);
  await page.getByRole("button", { name: "Show 2 events" }).click();
  await expect(button).toHaveAttribute("aria-expanded", "false");
  await expect(page.locator("#filters").getByRole("heading")).toHaveCount(0);
  await expect(count(page)).toBeFocused();
  await button.click();
  await page.getByRole("button", { name: "Clear", exact: true }).click();
  await expect(titles(page)).toHaveText(all);
  await expect(count(page)).toBeFocused();
});

test("a range the wrong way round", async ({ page }) => {
  await open(page, `?from=${day(20)}&to=${day(10)}`);
  await expect(page.getByText('"To" is before "From".').first()).toBeVisible();
});

test("filters stay between 1024 and 1279", async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 800 });
  await open(page);
  await expect(page.getByLabel("Filter and sort Place")).toBeHidden();
  await page.getByRole("button", { name: "Filters" }).click();
  await section(page, "Place").click();
  await box(page, "Country", "Japan").check();
  await expect(titles(page)).toHaveText(["Security days"]);
});

test("the header stays while one scrolls", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const many = Array.from({ length: 60 }, (_, i) => event(`Talk ${String(i + 1).padStart(2, "0")}`, { startsAt: day(i + 1) }));
  await serveEvents(page, many, []);
  await page.goto("./");
  await expect(titles(page)).toHaveCount(25);
  await page.mouse.wheel(0, 1200);
  await expect(titles(page).first()).not.toBeInViewport();
  await expect(page.locator("thead th").first()).toBeInViewport();
});

test("clearing moves the focus to the count", async ({ page }) => {
  await open(page, "?topic=ai");
  await page.getByRole("button", { name: "Clear all filters" }).click();
  await expect(titles(page)).toHaveText(all);
  await expect(count(page)).toBeFocused();
});

test("a To before today offers the past", async ({ page }) => {
  await open(page, `?to=${day(-5)}`);
  await expect(page.getByText("These days are over.")).toBeVisible();
  await page.getByRole("button", { name: "Show past events" }).click();
  await expect(titles(page)).toHaveText(["Old talk"]);
  await expect(count(page)).toBeFocused();
});

test("a card has three lines", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  const rows = page.locator("tbody tr");
  // Under the title: the date, the place, and the type with its topics.
  await expect(rows.first().locator("td:visible")).toHaveCount(4);
  await expect(rows.nth(0)).toContainText("Niš, Serbia", { useInnerText: true });
  await expect(rows.nth(0)).toContainText("Meetup · Software engineering · Free", { useInnerText: true });
  await expect(rows.nth(0)).toContainText("Rustaceans", { useInnerText: true });
  await expect(rows.nth(0)).toContainText("OWASP", { useInnerText: true });
  await expect(rows.nth(0)).not.toContainText("In person", { useInnerText: true });
  // Where the page stands says nothing of the event, and a description that only repeats the title neither.
  await serveEvents(page, [event("Twice", { provider: "Meetup", sourceId: "dev-events", description: "Twice" })], []);
  await page.reload();
  await expect(rows.first()).toContainText("dev.events", { useInnerText: true });
  await expect(rows.first()).not.toContainText("Page on", { useInnerText: true });
  await expect(rows.first()).not.toContainText("Twice\nTwice", { useInnerText: true });
  await serveEvents(page);
  await page.reload();
  await expect(rows).toHaveCount(4);
  await expect(rows.nth(1)).toContainText("Online", { useInnerText: true });
  await expect(rows.nth(2)).toContainText("Conference · Cloud & DevOps, AI & data · Hybrid · Paid", { useInnerText: true });
});

test("says once that venue, time and price are elsewhere, while no event has them", async ({ page }) => {
  const note = "Venue, start time and price are on each event's page.";
  await serveEvents(page, [event("Plain")], []);
  await page.goto("./");
  await expect(page.getByText(note)).toBeVisible();
  await serveEvents(page);
  await page.reload();
  await expect(titles(page)).toHaveCount(4);
  await expect(page.getByText(note)).toBeHidden();
});

test("two searches in four actions", async ({ page }) => {
  const soon = { startsAt: day(5), topics: ["ai" as const] };
  await serveEvents(page, [
    event("AI in Belgrade", { ...soon, city: "Belgrade", country: "RS" }),
    event("AI far away", { ...soon, country: "JP" }),
    event("AI next season", { ...soon, startsAt: day(60), country: "RS" }),
    event("Secure Berlin", { kind: "conference", country: "DE", topics: ["security"] }),
    event("Secure Tokyo", { kind: "conference", country: "JP", topics: ["security"] }),
  ], []);
  await page.goto("./");
  await page.getByRole("button", { name: "Serbia & region", exact: true }).click();
  await page.getByRole("button", { name: "Next 30 days", exact: true }).click();
  await choose(page, "Topics", "Topic", "AI & data");
  await expect(titles(page)).toHaveText(["AI in Belgrade"]);

  await page.goto("./");
  await page.getByRole("button", { name: "Conferences" }).click();
  await page.getByRole("searchbox", { name: "Search events" }).fill("germany");
  await choose(page, "Topics", "Topic", "Cybersecurity");
  await expect(titles(page)).toHaveText(["Secure Berlin"]);
});

const manyCountries = ["RS", "DE", "JP", "FR", "IT", "ES", "PL", "CZ", "AT", "CH", "NL", "BE"].map((country, i) =>
  event(`Talk ${country}`, { startsAt: day(i + 1), country, city: "Town", format: "in-person", topics: ["ai"] }),
);

test("a menu stays under the pointer while one ticks", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const many = Array.from({ length: 40 }, (_, i) =>
    event(`Talk ${i}`, { startsAt: day(i + 1), country: "RS", topics: i % 2 ? ["ai"] : ["software"] }),
  );
  await serveEvents(page, [...many, event("Unsorted", { country: "RS" })], []);
  await page.goto("./");
  await menu(page, "Topics");
  const ticked = box(page, "Topic", "AI & data");
  const before = (await ticked.boundingBox())!.y;
  await ticked.check();
  // Chips and a notice came in above the table.
  await expect(chipOf(page, "Topic: AI & data")).toBeVisible();
  await expect.poll(async () => Math.abs((await ticked.boundingBox())!.y - before)).toBeLessThan(2);
  // Taking it off again takes the chips and the notice away.
  await ticked.uncheck();
  await expect(chipOf(page, "Topic: AI & data")).toHaveCount(0);
  await expect.poll(async () => Math.abs((await ticked.boundingBox())!.y - before)).toBeLessThan(2);

  // Opened with the chips already there, the page has nowhere to scroll back to.
  await page.goto("./?topic=ai");
  await menu(page, "Topics");
  const at = (await ticked.boundingBox())!.y;
  await ticked.uncheck();
  await expect(chipOf(page, "Topic: AI & data")).toHaveCount(0);
  await expect.poll(async () => Math.abs((await ticked.boundingBox())!.y - at)).toBeLessThan(2);
});

test("a menu has its filters first, one scroll, and says what its box finds", async ({ page }) => {
  await serveEvents(page, manyCountries, []);
  await page.goto("./");
  await menu(page, "Place");
  const places = (await page.getByRole("group", { name: "Quick places" }).boundingBox())!.y;
  expect(places).toBeLessThan((await page.getByRole("group", { name: "Sort", exact: true }).boundingBox())!.y);
  const scrollers = await page.locator(".menu").evaluate(
    (menu) => [...menu.querySelectorAll("*")].filter((el) => getComputedStyle(el).overflowY === "auto").length,
  );
  expect(scrollers).toBe(0);
  await page.getByPlaceholder("Find a country").fill("Belgrade");
  await expect(page.getByText("No such country. For a city, use the search at the top.")).toBeVisible();
});

test("an empty result leads with its ways out", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await serveEvents(page);
  await page.goto("./?text=nothing-like-this&topic=ai");
  await expect(count(page)).toHaveText("No upcoming events");
  await expect(page.getByLabel("Sort by")).toBeHidden();
  await expect(page.getByText("Venue, start time and price")).toBeHidden();
  // In the order of the choices, the search before the filters.
  await expect(page.getByRole("button", { name: /^Remove .*events?\)$/ }).first()).toHaveText(
    "Remove Search: “nothing-like-this” (2 events)",
  );
});

test("two chips of one name are each taken off", async ({ page }) => {
  await open(page, "?country=Europe&where=europe");
  const chips = chipOf(page, "Place: Europe");
  await expect(chips).toHaveCount(2);
  await chips.first().click();
  await expect(chips).toHaveCount(1);
});

test("an active header icon differs by its shape", async ({ page }) => {
  await open(page);
  const icon = page.getByLabel("Filter and sort Topics").locator("path");
  await expect(icon).toHaveAttribute("fill", "none");
  await choose(page, "Topics", "Topic", "AI & data");
  await expect(icon).toHaveAttribute("fill", "currentColor");
});

test.describe("on a touch screen", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("a tapped button does not stay filled", async ({ page }) => {
    await open(page);
    const button = page.getByRole("button", { name: /^Filters/ });
    // A tap leaves the button under a pointer that such a screen cannot move away.
    await button.hover();
    expect(await button.evaluate((el) => el.matches(":hover"))).toBe(true);
    await button.evaluate((el) => Promise.all(el.getAnimations().map((animation) => animation.finished)));
    await expect(button).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  });
});

test("sorting from a menu does not move its button", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page);
  await menu(page, "Source");
  const funnel = page.getByLabel("Filter and sort Source");
  const at = (await funnel.boundingBox())!.x;
  await page.locator(".menu").getByRole("button", { name: "Z–A" }).click();
  await expect(page.getByRole("columnheader", { name: "Source" })).toHaveAttribute("aria-sort", "descending");
  expect((await funnel.boundingBox())!.x).toBe(at);
});

test("an empty result can clear all filters where it says so", async ({ page }) => {
  await open(page, "?text=nothing-like-this&topic=ai");
  // Among the ways out, under the line that says nothing matches, as well as beside the chips.
  const box = page.getByTestId("no-result");
  await box.getByRole("button", { name: "Clear all filters" }).click();
  await expect(count(page)).toBeFocused();
  await expect(box).toHaveCount(0);
  await expect(page.getByRole("searchbox", { name: "Search events" })).toHaveValue("");
});

test("the sort arrow turns the order round", async ({ page }) => {
  await open(page);
  const header = page.getByRole("columnheader", { name: "When" });
  await header.getByText("↑").click();
  await expect(header).toHaveAttribute("aria-sort", "descending");
});

test("an empty list with nothing chosen has nothing to clear", async ({ page }) => {
  await serveEvents(page, [], []);
  await page.goto("./");
  await expect(page.getByTestId("no-result")).toBeVisible();
  await expect(page.getByRole("button", { name: "Clear all filters" })).toHaveCount(0);
});

test("the list says it holds upcoming events, and leads to the past and back", async ({ page }) => {
  await open(page);
  await expect(count(page)).toHaveText("1–4 of 4 upcoming events");
  await page.getByRole("button", { name: "Show past events" }).click();
  await expect(titles(page)).toHaveText(["Old talk"]);
  await expect(count(page)).toHaveText("1–1 of 1 past event");
  await expect(count(page)).toBeFocused();
  await page.getByRole("button", { name: "Show upcoming events" }).click();
  await expect(titles(page)).toHaveText(all);
  await expect(count(page)).toBeFocused();
});

test("the panel opens with its groups closed, each saying what is chosen in it", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, "?topic=ai");
  await page.getByRole("button", { name: /^Filters/ }).click();
  for (const name of ["When", "Event", "Topics", "Format", "Place", "Source", "Price"]) {
    await expect(section(page, name)).toHaveAttribute("aria-expanded", "false");
  }
  await expect(page.locator("#filters").getByRole("checkbox")).toHaveCount(0);
  await expect(section(page, "Topics")).toHaveAccessibleName("Topics: AI & data");
  await expect(section(page, "Place")).toHaveAccessibleName("Place");

  await section(page, "Place").click();
  await expect(section(page, "Place")).toHaveAttribute("aria-expanded", "true");
  await box(page, "Country", "Germany").check();
  await expect(section(page, "Place")).toHaveAccessibleName("Place: Germany");
  await section(page, "Place").click();
  await expect(page.locator("#filters").getByRole("checkbox")).toHaveCount(0);

  await section(page, "When").click();
  await page.getByRole("radio", { name: "Past" }).check();
  await expect(section(page, "When")).toHaveAccessibleName("When: Past");
});

test("an open menu does not jump when the past events arrive", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await serveEvents(page);
  let answer!: () => void;
  const answered = new Promise<void>((resolve) => (answer = resolve));
  await page.route("**/data/past.json", async (route) => {
    await answered;
    await route.fallback();
  });
  await page.goto("./");
  await menu(page, "When");
  const radio = page.getByRole("radio", { name: "Past" });
  await radio.check();
  await expect(count(page)).toHaveText("Loading events…");
  const at = (await radio.boundingBox())!.y;
  answer();
  await expect(titles(page)).toHaveText(["Old talk"]);
  expect((await radio.boundingBox())!.y).toBe(at);
});
