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

async function choose(page: Page, filter: string, value: string) {
  await page.locator("summary", { hasText: filter }).click();
  await page.getByRole("group", { name: filter }).getByLabel(value).check();
}

test("lists what is to come, the soonest first, and hides what belongs to no topic", async ({ page }) => {
  await open(page);
  await expect(titles(page)).toHaveText(all);
  await expect(page.getByRole("status")).toHaveText("1–4 of 4 events");
  const link = page.locator("tbody tr a").first();
  await expect(link).toHaveAttribute("href", "https://example.com/rust-evening");
  await expect(link).toHaveAttribute("rel", "noopener noreferrer");
});

for (const [filter, value, expected] of [
  ["Topic", "AI & data", ["Model builders", "Cloud summit"]],
  ["Format", "In person", ["Rust evening", "Security days"]],
  ["Country", "Germany", ["Cloud summit"]],
  ["City", "Niš", ["Rust evening"]],
  ["Language", "Serbian", ["Rust evening"]],
  ["Price", "Free", ["Rust evening"]],
  ["Organizer", "AI Guild", ["Model builders"]],
  ["Event page on", "Luma", ["Model builders"]],
  ["Source", "developers.events", ["Cloud summit"]],
] as const) {
  test(`filters by ${filter.toLowerCase()}, and the address says so`, async ({ page }) => {
    await open(page);
    await choose(page, filter, value);
    await expect(titles(page)).toHaveText([...expected]);
    const address = page.url();
    await page.goto(address);
    await expect(titles(page)).toHaveText([...expected]);
  });
}

test("two values of one filter add up, and a filter is taken off again", async ({ page }) => {
  await open(page);
  await choose(page, "Country", "Germany");
  await page.getByRole("group", { name: "Country" }).getByLabel("Japan").check();
  await expect(titles(page)).toHaveText(["Cloud summit", "Security days"]);
  await page.getByRole("button", { name: "Remove Country: Germany" }).click();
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
    ["Online or hybrid", ["Model builders", "Cloud summit"]],
    ["Serbia & region", ["Rust evening"]],
    ["Europe", ["Rust evening", "Cloud summit"]],
    ["Next 7 days", ["Rust evening"]],
    ["Next 30 days", ["Rust evening", "Model builders"]],
  ] as const) {
    await page.getByRole("button", { name, exact: true }).click();
    await expect(titles(page)).toHaveText([...expected]);
    await page.getByRole("button", { name, exact: true }).click();
  }

  await page.getByLabel("From", { exact: true }).fill(day(40));
  await page.getByLabel("To", { exact: true }).fill(day(60));
  await expect(titles(page)).toHaveText(["Cloud summit"]);
});

test("shows nothing, and says how to get back", async ({ page }) => {
  await serveEvents(page);
  await page.goto("./?text=nothing-like-this");
  await expect(page.getByRole("status")).toHaveText("No events");
  await expect(page.getByText("Nothing matches “nothing-like-this” with these filters.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Clear search" })).toBeVisible();
  await page.getByRole("button", { name: "Clear all filters" }).click();
  await expect(titles(page)).toHaveText(all);
});

test("shows past events when asked", async ({ page }) => {
  await open(page);
  await page.getByLabel("Past events", { exact: true }).check();
  await expect(titles(page)).toHaveText(["Old talk"]);
  await expect(page).toHaveURL(/\?past=1$/);
});

test("sorts by a click on a column, and turns round on the next", async ({ page }) => {
  await open(page);
  const header = page.getByRole("columnheader", { name: "Event" });
  await header.getByRole("button").click();
  await expect(header).toHaveAttribute("aria-sort", "ascending");
  await expect(titles(page)).toHaveText(["Cloud summit", "Model builders", "Rust evening", "Security days"]);
  await header.getByRole("button").click();
  await expect(header).toHaveAttribute("aria-sort", "descending");
  await expect(titles(page)).toHaveText(["Security days", "Rust evening", "Model builders", "Cloud summit"]);
  await expect(page).toHaveURL(/sort=title&dir=desc/);
  // Each column can sort.
  for (const name of ["When", "Type", "Topics", "Format", "Place", "Source", "Price"]) {
    await page.getByRole("columnheader", { name }).getByRole("button").click();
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
  await page.getByLabel("Sort by").selectOption("title");
  await expect(titles(page).first()).toHaveText("Cloud summit");
  await page.getByRole("button", { name: "Filters" }).click();
  await choose(page, "Country", "Japan");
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
  await expect(page.locator("tbody tr a")).not.toHaveAttribute("href");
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
  await expect(sources.getByRole("link", { name: "developers.events" })).toBeVisible();
  await expect(sources.getByRole("link", { name: "CC BY-NC 4.0 licence" })).toBeVisible();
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
  await page.goto("./?format=constructor&price=__proto__&topic=toString");
  await expect(page.getByRole("button", { name: "Remove Format: constructor" })).toBeVisible();
  await page.getByRole("button", { name: "Clear all filters" }).click();
  await expect(titles(page)).toHaveText(all);
});

test("says how many unsorted events a topic hides, and shows them when asked", async ({ page }) => {
  await open(page);
  await choose(page, "Topic", "AI & data");
  await expect(titles(page)).toHaveCount(2);
  await expect(page.getByText("1 event with no topic yet is hidden")).toBeHidden();
  await serveEvents(page, [...upcoming, event("Unsorted talk")]);
  await page.reload();
  await expect(page.getByText("1 event with no topic yet is hidden")).toBeVisible();
  await page.getByRole("button", { name: "Include it" }).click();
  await expect(titles(page)).toHaveText(["Model builders", "Unsorted talk", "Cloud summit"]);
});

test("every choice can be seen and taken off with the filters closed on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await serveEvents(page);
  await page.goto("./?where=europe&when=month&past=0");
  await expect(page.getByRole("button", { name: "Filters (2)" })).toBeVisible();
  await page.getByRole("button", { name: "Remove Where: Europe" }).click();
  await expect(page.getByRole("button", { name: "Remove When: Next 30 days" })).toBeFocused();
  await page.getByRole("button", { name: "Remove When: Next 30 days" }).click();
  await expect(page.getByRole("searchbox", { name: "Search events" })).toBeFocused();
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
  await page.getByLabel("Past events", { exact: true }).check();
  await expect(page.getByRole("status")).toHaveText("Loading events…");
  await expect(page.getByLabel("Past events", { exact: true })).toBeVisible();
  answer();
  await page.getByRole("button", { name: "Show upcoming events" }).click();
  await expect(titles(page)).toHaveText(all);
});

for (const width of [390, 1024, 1280]) {
  test(`filter menus stay on the screen at ${width} px, and a click elsewhere closes them`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await serveEvents(page);
    await page.goto("./");
    if (width < 1024) await page.getByRole("button", { name: "Filters" }).click();
    for (const summary of await page.locator("summary").all()) {
      await summary.press("Enter");
      const box = (await page.locator("details[open] .menu").boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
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
  await expect(row).toContainText("AI Guild · Page on Luma · Serbian");
  await expect(row).toContainText("On now");
  await expect(row.getByRole("link")).toHaveAccessibleName("Long hackathon (opens in a new tab)");
  // No event says a price, so there is no column of dashes.
  await expect(page.getByRole("columnheader", { name: "Price" })).toHaveCount(0);
  await expect(page.getByText("Times are in your zone")).toBeHidden();
});

test("sorts by language from the list of choices, on a wide screen too", async ({ page }) => {
  await open(page);
  await page.getByLabel("Sort by").selectOption("language");
  await expect(titles(page)).toHaveText(["Model builders", "Cloud summit", "Rust evening", "Security days"]);
});

test("two quick places add up, and each is taken off on its own", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Serbia & region", exact: true }).click();
  await page.getByRole("button", { name: "Online or hybrid", exact: true }).click();
  await expect(titles(page)).toHaveText(["Rust evening", "Model builders", "Cloud summit"]);
  // Online events are listed now, so nothing says that they are not.
  await expect(page.getByText("Serbia & region is Serbia")).toBeHidden();
  await page.getByRole("button", { name: "Remove Where: Serbia & region" }).click();
  await expect(titles(page)).toHaveText(["Model builders", "Cloud summit"]);
  await expect(page).toHaveURL(/\?where=online$/);
});

test("says nothing of events without a country when they are asked for", async ({ page }) => {
  await open(page, "?where=region&country=-");
  await expect(page.getByRole("button", { name: "Remove Where: Serbia & region" })).toBeVisible();
  await expect(page.getByText("Serbia & region is Serbia")).toBeHidden();
});

test("says which countries the region is", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Serbia & region", exact: true }).click();
  await expect(page.getByText("Serbia & region is Serbia, Bosnia & Herzegovina")).toBeVisible();
});

test("a day typed over is still one step back", async ({ page }) => {
  await open(page);
  await page.getByLabel("From", { exact: true }).fill(day(10));
  await page.getByLabel("From", { exact: true }).fill(day(40));
  await page.goBack();
  await expect(page).toHaveURL(/meetup-browser\/$/);
  await expect(titles(page)).toHaveText(all);
});

test("a digit too many in a year does not break the page", async ({ page }) => {
  await open(page);
  await page.getByLabel("From", { exact: true }).fill("20267-01-01");
  await expect(page.getByRole("button", { name: "Remove From: 20267-01-01" })).toBeVisible();
  await page.getByRole("button", { name: "Clear all filters" }).click();
  await expect(titles(page)).toHaveText(all);
});
