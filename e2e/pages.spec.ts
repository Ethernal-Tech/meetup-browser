import { expect, test } from "@playwright/test";
import { serveEvents } from "./support/events";

test.beforeEach(({ page }) => serveEvents(page));

for (const colorScheme of ["light", "dark"] as const) {
  test(`the first page opens without errors, ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    const problems: string[] = [];
    page.on("pageerror", (error) => problems.push(String(error)));
    // Such as a script that the page's policy refuses, or a logo that is not there.
    page.on("console", (message) => {
      if (message.type() === "error") problems.push(message.text());
    });
    await page.goto("./");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Meetups and conferences");
    const logo = page.getByRole("img", { name: "Ethernal" });
    await expect(logo).toHaveJSProperty("complete", true);
    expect(await logo.evaluate((image: HTMLImageElement) => image.currentSrc)).toContain(
      colorScheme === "dark" ? "logo-light.svg" : "logo-dark.svg",
    );
    // The page itself must change too, not only the logo.
    await expect(page.locator("body")).toHaveCSS(
      "background-color",
      colorScheme === "dark" ? "rgb(6, 5, 7)" : "rgb(247, 245, 251)",
    );
    expect(problems).toEqual([]);
  });
}

for (const address of ["./", "./library/", "./privacy/", "./nothing-here/"]) {
  test(`the page at ${address} allows only what it needs`, async ({ page }) => {
    await page.goto(address);
    const policy = await page
      .locator('meta[http-equiv="Content-Security-Policy"]')
      .getAttribute("content");
    const { "script-src": scripts, ...rest } = Object.fromEntries(
      (policy ?? "").split("; ").map((part) => {
        const [name, ...values] = part.split(" ");
        return [name, values];
      }),
    );
    expect(rest).toEqual({
      "default-src": ["'self'"],
      "style-src": ["'self'", "'unsafe-inline'"],
      "connect-src": ["'self'", "https://generativelanguage.googleapis.com"],
      "object-src": ["'none'"],
      "base-uri": ["'none'"],
      "form-action": ["'none'"],
    });
    const [self, ...hashes] = scripts;
    expect(self).toBe("'self'");
    expect(hashes.length).toBeGreaterThan(0);
    for (const hash of hashes) expect(hash).toMatch(/^'sha256-[A-Za-z0-9+/]{43}='$/);
  });
}

test("a script that the build did not write does not run", async ({ page }) => {
  await page.goto("./");
  const refused = page.waitForEvent("console", (message) => message.text().includes("Content Security Policy"));
  const ran = await page.evaluate(() => {
    const script = document.createElement("script");
    script.textContent = "window.strangerRan = true";
    document.body.append(script);
    return "strangerRan" in window;
  });
  expect(ran).toBe(false);
  await refused;
});

test("an unknown address leads back to the events", async ({ page }) => {
  const response = await page.goto("./nothing-here/");
  expect(response?.status()).toBe(404);
  await expect(page).toHaveTitle("Page not found | Ascent");
  await page.getByRole("link", { name: "All events" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Meetups and conferences");
});

test("nothing sticks out on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("./");
  const extra = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(extra).toBe(0);
});
