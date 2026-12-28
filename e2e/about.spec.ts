// "Ask about this": one press and one choice ask about an event. Google is answered by the test.
import { expect, test, type Page } from "@playwright/test";
import { serveEvents } from "./support/events";
import { answerGemini, type Answer, type Sent } from "./support/gemini";

test.use({ timezoneId: "UTC" });

const madeKey = "made-up-key-for-tests-0001";
const ready = ["Who is it for?", "What is similar?", "What else is on near those days?"];
const asksAbout = /Number of the event that the visitor asks about: (\d+)/;

const panel = (page: Page) => page.locator("aside[data-chat]");
const log = (page: Page) => panel(page).getByRole("log");
const question = (page: Page) =>
  panel(page).getByRole("textbox", { name: /^(Describe what you want to find|Next question)$/ });
const about = (page: Page) => panel(page).locator("[data-about-event]");
const askAbout = (page: Page, title: string) =>
  page.getByRole("button", { name: `Ask AI about ${title}`, exact: true });
const inPanel = (page: Page, name: string) => panel(page).getByRole("button", { name, exact: true });
const latest = (sent: Sent[]) => sent.at(-1)!.input.at(-1)!.content.at(-1)!.text;

async function open(page: Page, answers: Answer[]) {
  await serveEvents(page);
  const sent = await answerGemini(page, answers);
  await page.goto("./");
  return sent;
}

/** Saves a key in the form of the open panel. The tests' address is a shared one, so none is kept from before. */
async function saveKey(page: Page) {
  await panel(page).getByLabel("Your Gemini API key").fill(madeKey);
  await panel(page).getByRole("checkbox", { name: /18/ }).check();
  await inPanel(page, "Save the key").click();
  await expect(panel(page).getByLabel("Your Gemini API key")).toHaveCount(0);
}

test("ask about one event", async ({ page }) => {
  const sent = await open(page, [{ reply: "This one.", picks: [{ number: 4, why: "Close to it." }] }]);
  await askAbout(page, "Cloud summit").click();
  await saveKey(page);
  await expect(about(page)).toContainText("About: Cloud summit");
  for (const name of ready) await expect(inPanel(page, name)).toBeVisible();
  // Another event takes its place.
  await askAbout(page, "Model builders").click();
  await expect(about(page)).toContainText("About: Model builders");
  await expect(question(page)).toBeFocused();
  await askAbout(page, "Cloud summit").click();

  await inPanel(page, "What is similar?").click();
  await expect(log(page)).toContainText("This one.");
  await expect(page.locator("tbody tr a > [data-title]")).toHaveText(["Security days"]);
  expect(latest(sent).match(asksAbout)?.[1]).toBe("3");
  expect(latest(sent)).toContain("What is similar?");

  // A typed question carries it too, until a new conversation.
  await question(page).fill("and the price?");
  sent.length = 0;
  await question(page).press("Enter");
  await expect.poll(() => sent.length).toBe(1);
  expect(latest(sent).match(asksAbout)?.[1]).toBe("3");
  await inPanel(page, "New conversation").click();
  await expect(about(page)).toHaveCount(0);
});

test("nothing is sent by the button", async ({ page }) => {
  const sent = await open(page, []);
  await askAbout(page, "Rust evening").click();
  await saveKey(page);
  await expect(about(page)).toContainText("About: Rust evening");
  await expect(log(page)).toBeEmpty();
  await page.getByRole("button", { name: "Show past events", exact: true }).click();
  await expect(page.locator("tbody tr a > [data-title]")).toHaveText(["Old talk"]);
  await expect(page.getByRole("button", { name: /^Ask AI about / })).toHaveCount(0);
  expect(sent).toHaveLength(0);
});

test("the event is kept and removed", async ({ page }) => {
  // A phone: the cards have the button too.
  await page.setViewportSize({ width: 390, height: 844 });
  const sent = await open(page, [{ reply: "Developers." }, { reply: "Sure." }]);
  await askAbout(page, "Cloud summit").click();
  await expect(panel(page).getByLabel("Your Gemini API key")).toBeVisible();
  await inPanel(page, "Who is it for?").click();
  await saveKey(page);
  await expect(log(page)).toContainText("Developers.");
  expect(latest(sent).match(asksAbout)?.[1]).toBe("3");
  await expect(about(page)).toContainText("About: Cloud summit");

  await inPanel(page, "Stop asking about this event").click();
  await expect(about(page)).toHaveCount(0);
  await question(page).fill("anything else?");
  await inPanel(page, "Send").click();
  await expect(log(page)).toContainText("Sure.");
  expect(latest(sent)).not.toMatch(asksAbout);
});

test("an event removed while its question waits for the key is not sent", async ({ page }) => {
  const sent = await open(page, [{ reply: "Sure." }]);
  await askAbout(page, "Cloud summit").click();
  await inPanel(page, "Who is it for?").click();
  await inPanel(page, "Stop asking about this event").click();
  await saveKey(page);
  await expect(log(page)).toContainText("Sure.");
  expect(latest(sent)).not.toMatch(asksAbout);
});
