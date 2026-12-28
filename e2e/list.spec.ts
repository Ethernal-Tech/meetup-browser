// The events that the visitor keeps with a star, and the calendar files. Google is answered by the test.
import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { idOf, serveEvents } from "./support/events";
import { answerGemini, type Answer } from "./support/gemini";

test.use({ timezoneId: "UTC" });

const titles = (page: Page) => page.locator("tbody tr a > [data-title]");
const count = (page: Page) => page.getByRole("status");
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const myList = (page: Page) => page.getByRole("button", { name: /^My list \(\d+\)$/ });
const note = (page: Page) => page.getByText("Kept in this browser. Other sites of the same owner can read it.");

async function open(page: Page, search = "") {
  await serveEvents(page);
  await page.goto(`./${search}`);
}

/** The text of the file that pressing the button downloads. */
async function downloaded(page: Page, press = button(page, "Add all to calendar")) {
  const [download] = await Promise.all([page.waitForEvent("download"), press.click()]);
  expect(download.suggestedFilename()).toBe("meetup-browser.ics");
  return readFile((await download.path())!, "utf8");
}

const uids = (file: string) => [...file.matchAll(/^UID:([a-z0-9-]+)@meetup-browser\r$/gm)].map((found) => found[1]);

test("keep events and download them", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page);
  await button(page, "Show past events").click();
  await button(page, "Save Old talk").click();
  await expect(button(page, "Remove Old talk from my list")).toHaveAttribute("aria-pressed", "true");
  await button(page, "Show upcoming events").click();
  await button(page, "Save Rust evening").click();

  await page.reload();
  await expect(myList(page)).toHaveText("My list (2)");
  await myList(page).click();
  await expect(page).toHaveURL(/\?saved=1$/);
  await expect(titles(page)).toHaveText(["Old talk", "Rust evening"]);
  await expect(count(page)).toHaveText("1–2 of 2 saved events");
  await expect(button(page, "Remove My list (2)")).toBeVisible();
  await expect(note(page)).toBeVisible();
  expect((await page.locator("tbody tr").first().boundingBox())!.y).toBeLessThan(400);
  expect(uids(await downloaded(page))).toEqual([idOf("Old talk"), idOf("Rust evening")]);
});

test("leaving my list", async ({ page }) => {
  await open(page, "?saved=1");
  await expect(page.getByText("Nothing is saved here.")).toBeVisible();
  await expect(myList(page)).toHaveCount(0);
  await button(page, "All").click();
  await expect(page).toHaveURL(/meetup-browser\/$/);
  await button(page, "Save Cloud summit").click();
  await myList(page).click();
  await expect(titles(page)).toHaveText(["Cloud summit"]);
  await button(page, "Meetups").click();
  await expect(page).toHaveURL(/\?kind=meetup$/);
  await expect(note(page)).toHaveCount(0);
  await page.goBack();
  await expect(titles(page)).toHaveText(["Cloud summit"]);
});

test("picks to the calendar", async ({ page }) => {
  await serveEvents(page);
  const picks: Answer = { reply: "These two.", picks: [{ number: 1, why: "Soon." }, { number: 3, why: "Cloud." }] };
  const sent = await answerGemini(page, [picks, { reply: "Yes.", filters: null, picks: [] }]);
  await page.goto("./");
  await button(page, "Save Security days").click();
  await page.getByRole("button", { name: /^Ask AI($| · )/ }).click();
  const panel = page.locator("aside[data-chat]");
  const question = panel.getByRole("textbox", { name: /^(Describe what you want to find|Next question)$/ });
  await question.fill("what is on?");
  await question.press("Enter");
  await panel.getByLabel("Your Gemini API key").fill("made-up-key-for-tests-0001");
  await panel.getByRole("checkbox", { name: /18/ }).check();
  await panel.getByRole("button", { name: "Save the key", exact: true }).click();
  await expect(panel.getByRole("log")).toContainText("These two.");

  const file = await downloaded(page, panel.getByRole("button", { name: "Add to calendar", exact: true }));
  expect(uids(file)).toEqual([idOf("Rust evening"), idOf("Cloud summit")]);

  await question.fill("and after?");
  await question.press("Enter");
  await expect(panel.getByRole("log")).toContainText("Yes.");
  // The fourth of the upcoming events that are in the question.
  expect(sent[1]!.input.at(-1)!.content.at(-1)!.text).toMatch(/Numbers of the events in the visitor's list: 4\b/);
});
