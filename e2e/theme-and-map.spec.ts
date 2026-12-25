import { expect, test, type Page } from "@playwright/test";
import { day, event, serveEvents } from "./support/events";

test.beforeEach(({ page }) => serveEvents(page));

const light = "rgb(247, 245, 251)";
const dark = "rgb(6, 5, 7)";
const body = (page: Page) => page.locator("body");
const choice = (page: Page) => page.getByRole("combobox", { name: "Theme" });
const logo = (page: Page) => page.getByRole("img", { name: "Ethernal" });

/** Errors of scripts, and what the policy of the page refused. */
function problemsOf(page: Page) {
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(String(error)));
  page.on("console", (message) => {
    if (message.type() === "error") problems.push(message.text());
  });
  return problems;
}

test("a theme is chosen and kept", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("./");
  await expect(choice(page)).toHaveValue("system");
  await expect(body(page)).toHaveCSS("background-color", dark);
  await expect(logo(page)).toHaveAttribute("src", /logo-light\.svg$/);

  await choice(page).selectOption({ label: "Light" });
  await expect(body(page)).toHaveCSS("background-color", light);
  await expect(logo(page)).toHaveAttribute("src", /logo-dark\.svg$/);

  await page.reload();
  await expect(choice(page)).toHaveValue("light");
  await expect(body(page)).toHaveCSS("background-color", light);
  await expect(logo(page)).toHaveAttribute("src", /logo-dark\.svg$/);
  await expect(logo(page)).toHaveJSProperty("complete", true);

  await choice(page).selectOption({ label: "System" });
  await expect(body(page)).toHaveCSS("background-color", dark);
  await expect(logo(page)).toHaveAttribute("src", /logo-light\.svg$/);
  expect(await page.evaluate(() => localStorage.getItem("theme"))).toBeNull();
});

test("an odd stored theme is the system one", async ({ page }) => {
  const problems = problemsOf(page);
  await page.addInitScript(() => localStorage.setItem("theme", "<script>"));
  await page.goto("./");
  await expect(choice(page)).toHaveValue("system");
  await expect(page.locator("html")).not.toHaveAttribute("data-theme");
  await expect(body(page)).toHaveCSS("background-color", light);
  expect(problems).toEqual([]);
});

test("blocked storage leaves the system theme, and a choice still works", async ({ page }) => {
  const problems = problemsOf(page);
  await page.addInitScript(() => {
    const blocked = () => {
      throw new DOMException("blocked", "SecurityError");
    };
    Object.assign(Storage.prototype, { getItem: blocked, setItem: blocked, removeItem: blocked });
  });
  await page.goto("./");
  await expect(choice(page)).toHaveValue("system");
  await expect(body(page)).toHaveCSS("background-color", light);
  await choice(page).selectOption({ label: "Dark" });
  await expect(body(page)).toHaveCSS("background-color", dark);
  await expect(choice(page)).toHaveValue("dark");
  expect(problems).toEqual([]);
});

test("the theme script is allowed by the policy", async ({ page }) => {
  const problems = problemsOf(page);
  await page.addInitScript(() => {
    localStorage.setItem("theme", "dark");
    const refused: string[] = [];
    Object.assign(window, { refused });
    document.addEventListener("securitypolicyviolation", (event) => refused.push(event.blockedURI));
  });
  // Without the scripts of the app, so that only the one of the theme can have done it: the choice
  // is there before the first paint, not after the page has come to life.
  await page.route("**/_next/**/*.js", (route) => route.abort());
  await page.goto("./");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(body(page)).toHaveCSS("background-color", dark);
  await expect(logo(page)).toHaveAttribute("src", /logo-light\.svg$/);
  expect(await page.evaluate(() => (window as unknown as { refused: string[] }).refused)).toEqual([]);
  // Only the aborted scripts of the app are complained about.
  expect(problems.filter((problem) => !problem.includes("ERR_FAILED"))).toEqual([]);
});

const places = [
  event("Meet in Niš", { startsAt: day(3), city: "Niš", country: "RS", format: "in-person", topics: ["software"] }),
  event("Meet online", { startsAt: day(5), format: "online", topics: ["ai"] }),
];

for (const width of [1280, 390]) {
  test(`a place opens in Google Maps at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await serveEvents(page, places, []);
    await page.goto("./");
    const link = page.getByRole("link", { name: "Niš, Serbia, open in Google Maps (opens in a new tab)" });
    await expect(link).toHaveAttribute("href", "https://www.google.com/maps/search/?api=1&query=Ni%C5%A1%2C%20Serbia");
    await expect(link).toHaveAttribute("target", "_blank");
    await expect(link).toHaveAttribute("rel", "noopener noreferrer");
    await expect(link).toContainText("Niš, Serbia");
    // "Online" is no place on a map.
    await expect(page.getByRole("link", { name: /Google Maps/ })).toHaveCount(1);
    await expect(page.locator("tbody tr").nth(1)).toContainText("Online");
  });
}
