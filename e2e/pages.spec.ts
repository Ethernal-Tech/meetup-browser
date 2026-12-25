import { expect, test } from "@playwright/test";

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
    const logo = page.getByAltText("Ethernal");
    await expect(logo).toHaveJSProperty("complete", true);
    expect(await logo.evaluate((image: HTMLImageElement) => image.currentSrc)).toContain(
      colorScheme === "dark" ? "logo-light.svg" : "logo-dark.svg",
    );
    expect(problems).toEqual([]);
  });
}

test("the page carries its security policy", async ({ page }) => {
  await page.goto("./");
  const policy = page.locator('meta[http-equiv="Content-Security-Policy"]');
  await expect(policy).toHaveAttribute("content", /default-src 'self'.*object-src 'none'/);
});

test("an unknown address leads back to the events", async ({ page }) => {
  const response = await page.goto("./nothing-here/");
  expect(response?.status()).toBe(404);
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
