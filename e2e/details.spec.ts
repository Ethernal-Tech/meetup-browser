import { expect, test, type Page } from "@playwright/test";
import { day, event, idOf, past, serveDetails, serveEvents } from "./support/events";

// The days of the made-up events are counted in UTC.
test.use({ timezoneId: "UTC" });

const summit = event("Summit", {
  kind: "conference",
  details: true,
  startsAt: day(10),
  city: "Berlin",
  country: "DE",
  venue: "Hall 1",
  format: "hybrid",
  topics: ["cloud"],
  language: "en",
  sourceId: "confs-tech",
  alsoIn: ["developers-events"],
});
const meetup = event("Rust evening", { startsAt: day(3), organizer: "Rustaceans" });
const plain = event("Plain", { startsAt: day(20) });
const words = "Three days of talks on running software.";
// An amount and a currency stand in the file of an older job, and are never shown.
const detail = { description: words, price: { kind: "paid", amount: 1299, currency: "USD" } };

const panel = (page: Page) => page.getByRole("dialog");
const count = (page: Page) => page.locator("#events").getByRole("status");
const titles = (page: Page) => page.locator("tbody tr a > [data-title]");
const button = (page: Page, title: string) => page.getByRole("button", { name: `Details: ${title}`, exact: true });
const close = (page: Page) => panel(page).getByRole("button", { name: "Close" });
const failed = (page: Page) => page.getByRole("alert").filter({ hasText: "could not be loaded" });

async function open(page: Page, search = "", events = [meetup, summit, plain]) {
  await serveEvents(page, events);
  await serveDetails(page, { [summit.id]: detail });
  await page.goto(`./${search}`);
  await expect(page.getByRole("table")).toBeVisible();
}

test("shows what the organizer says", async ({ page }) => {
  await open(page);
  await button(page, "Summit").click();
  await expect(panel(page)).toHaveAccessibleName("Summit");
  await expect(panel(page)).toContainText(words);
  await expect(panel(page)).toContainText("Paid");
  await expect(panel(page)).not.toContainText(/1299|1,299|USD|\$/);
  // Once for the description, once for the price.
  await expect(panel(page).getByText("From the organizer's page")).toHaveCount(2);
  for (const known of ["Hybrid", "Conference", "Cloud & DevOps", "English", "confs.tech, developers.events"]) {
    await expect(panel(page)).toContainText(known);
  }
  await expect(panel(page).getByRole("link", { name: /^Hall 1, Berlin, Germany, open in Google Maps/ })).toBeVisible();
  const link = panel(page).getByRole("link", { name: "Open the organizer's page" });
  await expect(link).toHaveAttribute("href", "https://example.com/summit");
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link).toHaveAttribute("rel", "noopener noreferrer");
  // Nothing is said of what is not known.
  await expect(panel(page)).not.toContainText("Organizer:");
  await expect(panel(page).getByRole("term").filter({ hasText: /^Organizer$/ })).toHaveCount(0);
});

test("the words of the source win over those of the page, and all are only text", async ({ page }) => {
  const hostile = '<img src=x onerror="window.pwned=1">';
  const listed = event("Listed", { details: true, description: "What the list says.", price: "free", url: "javascript:window.pwned=1" });
  const marked = event("Marked", { details: true, organizer: hostile });
  await serveEvents(page, [listed, marked]);
  await serveDetails(page, { [listed.id]: detail, [marked.id]: { description: hostile, price: { kind: "cheap" } } });
  await page.goto("./");
  await button(page, "Listed").click();
  await expect(panel(page)).toContainText("What the list says.");
  await expect(panel(page)).toContainText("Free");
  await expect(panel(page)).not.toContainText(words);
  await expect(panel(page).getByText("From the organizer's page")).toHaveCount(0);
  await expect(panel(page).getByRole("link", { name: "Open the organizer's page" })).toHaveCount(0);
  await close(page).click();

  await button(page, "Marked").click();
  await expect(panel(page)).toContainText(hostile);
  await expect(panel(page).getByRole("term").filter({ hasText: /^Price$/ })).toHaveCount(0);
  await expect(page.locator("dialog img")).toHaveCount(0);
  expect(await page.evaluate(() => "pwned" in window)).toBe(false);
});

test("offers details only where there are some", async ({ page }) => {
  await open(page);
  await expect(button(page, "Rust evening")).toBeVisible();
  await expect(button(page, "Summit")).toBeVisible();
  await expect(button(page, "Plain")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Details/ })).toHaveCount(2);
});

test("ignores an event that is gone", async ({ page }) => {
  await open(page, `?event=${summit.id}`);
  await expect(panel(page)).toHaveAccessibleName("Summit");
  for (const value of ["owasp-000000000000", encodeURIComponent("<img src=x>")]) {
    await page.goto(`./?event=${value}`);
    await expect(titles(page)).toHaveCount(3);
    await expect(panel(page)).toHaveCount(0);
    await expect(page.locator("main img")).toHaveCount(0);
  }
});

test("keeps the list as it was", async ({ page }) => {
  const many = Array.from({ length: 40 }, (_, i) =>
    event(`Talk ${String(i + 1).padStart(2, "0")}`, { startsAt: day(i + 1), organizer: "Ops Ltd" }),
  );
  await serveEvents(page, many, []);
  await page.goto("./?page=2");
  await expect(titles(page).first()).toHaveText("Talk 26");

  await button(page, "Talk 40").click();
  await expect(panel(page)).toHaveAccessibleName("Talk 40");
  await expect(page).toHaveURL(new RegExp(`\\?page=2&event=${idOf("Talk 40")}$`));
  const scrolled = await page.evaluate(() => window.scrollY);
  await close(page).click();
  await expect(panel(page)).toHaveCount(0);
  await expect(page).toHaveURL(/\?page=2$/);
  await expect(titles(page).first()).toHaveText("Talk 26");
  await expect(button(page, "Talk 40")).toBeFocused();
  expect(await page.evaluate(() => window.scrollY)).toBe(scrolled);

  await button(page, "Talk 30").click();
  await expect(panel(page)).toBeVisible();
  await page.goBack();
  await expect(panel(page)).toHaveCount(0);
  await expect(page).toHaveURL(/\?page=2$/);
  await expect(button(page, "Talk 30")).toBeFocused();

  // Forward brings it again, and Esc takes it off as the button does.
  await page.goForward();
  await expect(panel(page)).toHaveAccessibleName("Talk 30");
  await page.keyboard.press("Escape");
  await expect(panel(page)).toHaveCount(0);
  await expect(page).toHaveURL(/\?page=2$/);

  // No step of a panel is left in the way.
  await page.goBack();
  await expect(page).toHaveURL("about:blank");
});

test("says when the details cannot be loaded", async ({ page }) => {
  const listed = event("Held", { details: true, organizer: "AI Guild" });
  await serveEvents(page, [listed]);
  await page.route("**/data/details.json", (route) => route.fulfill({ status: 500 }));
  await page.goto("./");
  await button(page, "Held").click();
  await expect(failed(page)).toBeVisible();
  await expect(panel(page)).toContainText("AI Guild");

  await page.unroute("**/data/details.json");
  // A file of another shape is no better than none.
  await page.route("**/data/details.json", (route) => route.fulfill({ json: { events: [] } }));
  await panel(page).getByRole("button", { name: "Try again" }).click();
  await expect(failed(page)).toBeVisible();

  await page.unroute("**/data/details.json");
  await serveDetails(page, { [listed.id]: detail });
  await panel(page).getByRole("button", { name: "Try again" }).click();
  await expect(panel(page)).toContainText(words);
  await expect(failed(page)).toHaveCount(0);
  await expect(close(page)).toBeFocused();
  await expect(close(page)).toHaveAttribute("title", "Close");
  await expect(close(page)).toHaveText("");
  await expect(close(page).locator("svg")).toHaveCount(1);
});

test("loads the details only when asked", async ({ page }) => {
  let asked = 0;
  page.on("request", (request) => {
    if (request.url().endsWith("/data/details.json")) asked += 1;
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  expect(asked).toBe(0);

  await button(page, "Rust evening").click();
  await expect(panel(page)).toContainText("Rustaceans");
  expect(await panel(page).boundingBox()).toEqual({ x: 0, y: 0, width: 390, height: 844 });
  await close(page).click();
  expect(asked).toBe(0);

  for (let time = 0; time < 2; time++) {
    await button(page, "Summit").click();
    await expect(panel(page)).toContainText(words);
    expect(await panel(page).evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
    await close(page).click();
    await expect(panel(page)).toHaveCount(0);
  }
  expect(asked).toBe(1);

  // On a wide screen it stands at the side, beside the list.
  await page.setViewportSize({ width: 1280, height: 800 });
  await button(page, "Summit").click();
  const box = (await panel(page).boundingBox())!;
  expect(box.x).toBeGreaterThan(600);
  expect([box.x + box.width, box.y, box.height]).toEqual([1280, 0, 800]);
});

test("opens from an id of another of its sources", async ({ page }) => {
  const other = idOf("Summit, as another source lists it");
  const merged = event("Summit", { startsAt: day(10), details: true, alsoIds: [other] });
  await serveEvents(page, [merged]);
  await serveDetails(page, { [merged.id]: detail });
  await page.goto(`./?event=${other}`);
  await expect(panel(page)).toHaveAccessibleName("Summit");
  await expect(panel(page)).toContainText(detail.description);
});

test("opens over picked events and returns to them", async ({ page }) => {
  const picked = event("Summit", { startsAt: day(10), details: true });
  await serveEvents(page, [picked, event("Other", { startsAt: day(11) })]);
  await serveDetails(page, { [picked.id]: detail });
  await page.goto(`./?pick=${picked.id}`);
  await button(page, "Summit").click();
  await expect(page).toHaveURL(new RegExp(`\\?pick=${picked.id}&event=${picked.id}$`));
  await close(page).click();
  await expect(page).toHaveURL(new RegExp(`\\?pick=${picked.id}$`));
  await expect(count(page)).toContainText("picked");
});

test("opens from a shared address", async ({ page }) => {
  const many = Array.from({ length: 30 }, (_, i) =>
    event(`Talk ${String(i + 1).padStart(2, "0")}`, { startsAt: day(i + 1), organizer: "Ops Ltd" }),
  );
  await serveEvents(page, many);
  await page.goto(`./?page=2&event=${idOf("Talk 03")}`);
  await expect(panel(page)).toHaveAccessibleName("Talk 03");
  await page.keyboard.press("Escape");
  await expect(panel(page)).toHaveCount(0);
  await expect(page).toHaveURL(/\?page=2$/);
  await expect(count(page)).toBeFocused();
  // The step was replaced, so there is none to go back to but what was before.
  await page.goBack();
  await expect(page).toHaveURL("about:blank");

  // Whatever the filters leave out, and among the past events too.
  await page.goto(`./?past=1&text=nothing&event=${past[0]!.id}`);
  await expect(panel(page)).toHaveAccessibleName("Old talk");
  await close(page).click();
  await expect(page).toHaveURL(/\?text=nothing&past=1$/);
  await expect(count(page)).toBeFocused();
});

test("says that an event is on now", async ({ page }) => {
  const running = event("Running", { startsAt: day(-1), endsAt: day(1), organizer: "Ops Ltd" });
  await open(page, "", [running, meetup]);
  await button(page, "Running").click();
  await expect(panel(page).getByText("On now", { exact: true })).toBeVisible();
  await close(page).click();
  await button(page, "Rust evening").click();
  await expect(panel(page)).toContainText("Rustaceans");
  await expect(panel(page).getByText("On now")).toHaveCount(0);
});

test("says whose time the hour of an event is", async ({ page }) => {
  const timed = event("Timed", { startsAt: `${day(10)}T18:00:00+02:00`, organizer: "Ops Ltd" });
  await open(page, "", [timed, meetup]);
  await button(page, "Timed").click();
  await expect(panel(page)).toContainText("16:00");
  await expect(panel(page).getByText("Your time (UTC)", { exact: true })).toBeVisible();
  await close(page).click();
  // A day without an hour is the same day everywhere.
  await button(page, "Rust evening").click();
  await expect(panel(page)).toContainText("Rustaceans");
  await expect(panel(page).getByText("Your time")).toHaveCount(0);
});

test("shows what the list knows while the details load", async ({ page }) => {
  await serveEvents(page, [summit]);
  let answer!: () => void;
  const answered = new Promise<void>((resolve) => (answer = resolve));
  await page.route("**/data/details.json", async (route) => {
    await answered;
    await route.fulfill({ json: { events: { [summit.id]: detail } } });
  });
  await page.goto("./");
  await button(page, "Summit").click();
  const loading = panel(page).getByRole("status");
  await expect(loading).toHaveText("Loading more from the organizer's page…");
  for (const known of ["Hall 1, Berlin, Germany", "Conference", "confs.tech, developers.events"]) {
    await expect(panel(page)).toContainText(known);
  }
  await expect(panel(page)).not.toContainText(words);
  answer();
  await expect(panel(page)).toContainText(words);
  await expect(loading).toHaveCount(0);
});

test("the list behind an open panel does not scroll", async ({ page }) => {
  const many = Array.from({ length: 40 }, (_, i) => event(`Talk ${i}`, { startsAt: day(i + 1), organizer: "Ops Ltd" }));
  await page.setViewportSize({ width: 1280, height: 800 });
  await serveEvents(page, many, []);
  await page.goto("./");
  const scrolled = () => page.evaluate(() => window.scrollY);
  await button(page, "Talk 10").click();
  await expect(panel(page)).toBeVisible();
  const before = await scrolled();
  // Over the backdrop, left of the panel.
  await page.mouse.move(200, 400);
  await page.mouse.wheel(0, 600);
  // Nothing is awaited that would tell of a scroll that must not happen.
  await page.waitForTimeout(500);
  expect(await scrolled()).toBe(before);
  // The same wheel does move the list once the panel is gone.
  await close(page).click();
  await expect(panel(page)).toHaveCount(0);
  await page.mouse.wheel(0, 600);
  await expect.poll(scrolled).toBeGreaterThan(before);
});

test("a long title leaves room to read on a small screen", async ({ page }) => {
  const long = "Conference on the reliability of very large systems ".repeat(4).slice(0, 200);
  const wordy = event(long, { details: true });
  await page.setViewportSize({ width: 320, height: 256 });
  await serveEvents(page, [wordy]);
  await serveDetails(page, { [wordy.id]: detail });
  await page.goto(`./?event=${wordy.id}`);
  await expect(panel(page)).toContainText(words);
  const heading = panel(page).getByRole("heading");
  expect((await heading.boundingBox())!.height).toBeLessThanOrEqual(256 * 0.3 + 1);
  // More than half of the screen is left under the title, and the words start there.
  const header = (await heading.locator("..").boundingBox())!;
  expect(header.height).toBeLessThan(128);
  await expect(panel(page).getByText(words)).toBeInViewport();
  // The rest of the title is read by scrolling it.
  expect(await heading.evaluate((el) => ((el.scrollTop = el.scrollHeight), el.scrollTop))).toBeGreaterThan(0);
  await expect(close(page)).toBeFocused();
  await expect(close(page)).toBeInViewport();
});
