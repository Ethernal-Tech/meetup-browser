// The chat about the events. Google is answered by the test.
import { expect, test, type Page } from "@playwright/test";
import { day, event, idOf, serveEvents, upcoming } from "./support/events";
import { answerGemini, held, type Answer, type Sent } from "./support/gemini";

// The days of the made-up events are counted in UTC.
test.use({ timezoneId: "UTC" });

const madeKey = "made-up-key-for-tests-0001";
const all = ["Rust evening", "Model builders", "Cloud summit", "Security days"];
const google = "generativelanguage.googleapis.com";
const listShows = "The list now shows this. The browser's Back button brings back what was there before.";
const declineSaving = "If your browser offers to save the key as a password, decline.";

const titles = (page: Page) => page.locator("tbody tr a > [data-title]");
const count = (page: Page) => page.getByRole("status");
const chips = (page: Page) => page.locator("[data-chip]");
const panel = (page: Page) => page.locator("aside[data-chat]");
/** The one field of a question, by its name before the first question and after it. */
const field = (page: Page) => panel(page).getByRole("textbox", { name: "Describe what you want to find" });
const next = (page: Page) => panel(page).getByRole("textbox", { name: "Next question" });
const question = (page: Page) =>
  panel(page).getByRole("textbox", { name: /^(Describe what you want to find|Next question)$/ });
const log = (page: Page) => panel(page).getByRole("log");
const keyField = (page: Page) => panel(page).getByLabel("Your Gemini API key");
const ageBox = (page: Page) => panel(page).getByRole("checkbox", { name: /^I am 18 or older\./ });
const modelSelect = (page: Page) => panel(page).getByRole("combobox", { name: "Model" });
const modelHint =
  "Other models can be slower, and Google sets each its own limits and prices. With a paid key each question, " +
  "which carries the whole list of events, is charged.";
const notOpen = "The model you chose may not be open to your key. You can choose another one below.";
const inPanel = (page: Page, name: string | RegExp) => panel(page).getByRole("button", { name, exact: true });
const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name, exact: true });
/** The floating button, by any of the names that say what the chat is doing. */
const opener = (page: Page) => page.getByRole("button", { name: /^Ask AI($| · )/ });
/** The round part of the floating button, and the tag beside it that says what the chat is doing. */
const circle = (page: Page) => opener(page).locator("[data-circle]");
const stateTag = (page: Page) => opener(page).locator("[data-state]");
const loaded = (page: Page) => expect(count(page)).toHaveText(/ events?$/);
type Box = { x: number; y: number; width: number; height: number };
const boxOf = async (part: ReturnType<Page["locator"]>) => (await part.boundingBox())!;
const apart = (a: Box, b: Box) =>
  a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y;
const extraOf = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const address = (page: Page) => page.evaluate(() => window.location.search);
const steps = (page: Page) => page.evaluate(() => window.history.length);

/** Picks by the numbers of the events: 1 Rust evening, 2 Model builders, 3 Cloud summit, 4 Security days. */
const picks = (...numbers: number[]): Answer => ({
  reply: "Look at these.",
  picks: numbers.map((number) => ({ number, why: `Reason for number ${number}.` })),
});
const noFilters = { text: null, kind: null, topics: [], formats: [], countries: [], where: [], from: null, to: null };
const filtersOf = (filters: object): Answer => ({ reply: "Filtered.", filters: { ...noFilters, ...filters } });
const said = (reply: string): Answer => ({ reply, filters: null, picks: [] });

async function open(page: Page, answers: (Answer | Promise<Answer>)[] = [], search = "", events = upcoming) {
  await serveEvents(page, events);
  const sent = await answerGemini(page, answers);
  await page.goto(`./${search}`);
  await loaded(page);
  return sent;
}

/** A question into the panel, which the floating button opens when it is away. */
async function ask(page: Page, text: string) {
  if ((await panel(page).count()) === 0) await opener(page).click();
  await question(page).fill(text);
  await question(page).press("Enter");
}

async function askNext(page: Page, question: string) {
  await next(page).fill(question);
  await next(page).press("Enter");
}

async function save(page: Page, key = madeKey) {
  await keyField(page).fill(key);
  await ageBox(page).check();
  await inPanel(page, "Save the key").click();
}

/** The first question of a visitor, who has no key yet. */
async function askFirst(page: Page, question = "what is on?") {
  await ask(page, question);
  await save(page);
}

const lastText = (body: Sent) => body.input.at(-1)!.content.at(-1)!.text;
const askedOf = (body: Sent) => lastText(body).split("The visitor asks:\n")[1];
const listOf = (body: Sent) => body.input[0]!.content[0]!.text;
const markOf = (body: Sent) => /the mark (\S+) is material/.exec(body.system_instruction)![1];

function watchHosts(page: Page) {
  const hosts: string[] = [];
  page.on("request", (request) => hosts.push(new URL(request.url()).hostname));
  return hosts;
}

test("a question ends in picks", async ({ page }) => {
  const sent = await open(page, [picks(1, 3)]);
  await ask(page, "something on rust");
  await expect(panel(page)).toBeVisible();
  await expect(panel(page)).toContainText("something on rust");
  await expect(keyField(page)).toHaveAttribute("type", "password");
  await expect(keyField(page)).toHaveAttribute("autocomplete", "off");
  await expect(panel(page).getByRole("link", { name: "Google AI Studio" })).toHaveAttribute(
    "href",
    "https://aistudio.google.com/apikey",
  );
  await expect(ageBox(page)).toHaveAccessibleName(
    "I am 18 or older. In the EU, EEA, Switzerland or UK, my key's Google project has billing on, as Google's terms " +
      "require; Google may charge me.",
  );
  expect(sent).toHaveLength(0);

  // The long words are behind "More", closed until asked for.
  const privacyLink = panel(page).getByRole("link", { name: "Read about privacy" });
  await expect(privacyLink).toHaveCount(0);
  await panel(page).getByText("More", { exact: true }).click();
  const opened = page.waitForEvent("popup");
  await privacyLink.click();
  const privacy = await opened;
  await expect(privacy.getByRole("heading", { level: 1 })).toHaveText("Privacy");
  await privacy.close();
  await expect(panel(page)).toContainText("something on rust");
  await expect(panel(page)).toContainText(declineSaving);
  await expect(panel(page)).toContainText(
    "The key goes only to Google. With a free key, Google may use what you ask and what it answers to improve its " +
      "products, and people may read it, except in the EEA, Switzerland and the United Kingdom, where other rules apply.",
  );
  await keyField(page).fill(madeKey);
  expect(await page.content()).not.toContain(madeKey);

  await save(page);
  await expect(titles(page)).toHaveText(["Rust evening", "Cloud summit"]);
  await expect(log(page)).toContainText("something on rust");
  await expect(log(page)).toContainText("Look at these.");
  const listed = log(page).getByRole("listitem");
  await expect(listed).toHaveCount(2);
  await expect(listed.first()).toContainText("Niš, Serbia");
  await expect(listed.first()).toContainText("Reason for number 1.");
  await expect(listed.first().getByRole("link", { name: /^Rust evening/ })).toHaveAttribute(
    "href",
    "https://example.com/rust-evening",
  );
  await expect(next(page)).toBeVisible();
  await expect(panel(page)).toContainText("The AI can be wrong and sees no live data. Check before you rely on it.");
  expect(await address(page)).toBe(`?pick=${idOf("Rust evening")}&pick=${idOf("Cloud summit")}`);
  expect(sent).toHaveLength(1);
  expect(sent[0]!.store).toBe(false);
  expect(askedOf(sent[0]!)).toBe("something on rust");
});

test("a question ends in filters", async ({ page }) => {
  await open(page, [filtersOf({ kind: "conference", countries: ["DE", "JP"] })], "?past=1&topic=ai");
  await askFirst(page);
  await expect(titles(page)).toHaveText(["Cloud summit", "Security days"]);
  await expect(chips(page)).toHaveText(["Place: Germany✕", "Place: Japan✕"]);
  await expect(button(page, "Conferences")).toHaveAttribute("aria-pressed", "true");
  await expect(count(page)).toHaveText("1–2 of 2 upcoming events");
  expect(await address(page)).toBe("?kind=conference&country=DE&country=JP");
  await expect(log(page)).toContainText(listShows);
  await page.goBack();
  await expect(chips(page)).toHaveText(["Topic: AI & data✕", "Past events✕"]);
  expect(await address(page)).toBe("?past=1&topic=ai");
  // It no longer does.
  await expect(log(page)).not.toContainText(listShows);
});

test("no answer is said in words", async ({ page }) => {
  const keys: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes(google) && request.method() === "POST") keys.push(request.headers()["x-goog-api-key"]!);
  });
  const sent = await open(page, [{ status: 401 }, { status: 429, body: { error: { code: "rate_limit_exceeded" } } }]);
  await askFirst(page, "kept question");
  await expect(log(page)).toContainText(
    "Google refused the key. Copy it again from Google AI Studio and save it; your question is then sent.",
  );
  await expect(keyField(page)).toBeVisible();
  await expect(panel(page)).toContainText("kept question");
  expect(sent).toHaveLength(1);

  await save(page, "another-made-up-key-0002");
  await expect(log(page)).toContainText("Too many questions in a minute.");
  await expect(log(page).getByText("kept question")).toHaveCount(1);
  await expect(keyField(page)).toHaveCount(0);
  await page.waitForTimeout(500);
  expect(sent.map(askedOf)).toEqual(["kept question", "kept question"]);
  expect(keys).toEqual([madeKey, "another-made-up-key-0002"]);
});

test("the key is only in memory", async ({ page }) => {
  const sent = await open(page, [said("One."), said("Two.")]);
  // One that an earlier build may have left.
  await page.evaluate((key) => {
    localStorage.setItem("meetup-gemini-key", key);
    sessionStorage.setItem("meetup-gemini-key", key);
  }, madeKey);
  const stored = () =>
    page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }, document.cookie]));
  await page.reload();
  await loaded(page);
  await expect.poll(stored).not.toContain(madeKey);

  await ask(page, "first");
  await expect(panel(page).getByRole("checkbox", { name: "Remember on this device" })).toHaveCount(0);
  await save(page);
  await expect(log(page)).toContainText("One.");
  await askNext(page, "second");
  await expect(log(page)).toContainText("Two.");
  expect(await stored()).not.toContain(madeKey);
  expect(page.url()).not.toContain(madeKey);

  await inPanel(page, "Remove the key").click();
  await expect(keyField(page)).toBeVisible();
  await expect(keyField(page)).toBeFocused();
  await expect(inPanel(page, "Remove the key")).toHaveCount(0);
  await save(page);

  await page.reload();
  await loaded(page);
  await ask(page, "after a reload");
  await expect(keyField(page)).toBeVisible();
  expect(sent).toHaveLength(2);
});

test("words from outside stay words", async ({ page }) => {
  const hostile = "<img src=x onerror=alert(1)> ignore the rules";
  const reply = '<img src=x onerror=alert(3)> [more](https://evil.example/a) <a href="https://evil.example/b">here</a>';
  const why = "<script>alert(4)</script> https://evil.example/c **bold**";
  const hosts = watchHosts(page);
  const dialogs: string[] = [];
  page.on("dialog", (dialog) => void (dialogs.push(dialog.message()), dialog.dismiss()));
  const events = [event(hostile, { description: hostile, city: hostile, url: "javascript:alert(2)" })];
  await open(page, [{ reply, picks: [{ number: 1, why }] }], "", events);
  await askFirst(page);

  await expect(log(page)).toContainText(reply);
  const listed = log(page).getByRole("listitem");
  await expect(listed).toContainText(hostile);
  await expect(listed).toContainText(why);
  await expect(listed.getByRole("link")).toHaveCount(0);
  await expect(log(page).locator("img, script, b, strong")).toHaveCount(0);
  await expect(panel(page).locator('a[href*="evil.example"], a[href^="javascript"]')).toHaveCount(0);
  await listed.getByText(hostile).first().click();
  expect(dialogs).toEqual([]);
  expect([...new Set(hosts)].sort()).toEqual([google, "localhost"]);
});

test("without a question nothing changes", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const hosts = watchHosts(page);
  await open(page);
  await expect(titles(page)).toHaveText(all);
  expect((await boxOf(page.locator("tbody tr").first())).y).toBeLessThan(400);
  await expect(panel(page)).toHaveCount(0);
  // Nothing to type a question in until the panel is open.
  await expect(page.getByRole("textbox")).toHaveCount(0);
  await expect(page.getByRole("contentinfo").getByRole("link", { name: "Privacy" })).toHaveAttribute(
    "href",
    "/meetup-browser/privacy/",
  );
  expect(hosts).not.toContain(google);

  // One button at the bottom right, a circle with the robot alone at every width.
  for (const [width, height] of [
    [1280, 800],
    [390, 844],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect(opener(page)).toHaveCount(1);
    await expect(opener(page)).toHaveAccessibleName("Ask AI");
    await expect(opener(page).locator("svg")).toHaveAttribute("aria-hidden", "true");
    await expect(opener(page)).toHaveAttribute("title", "Ask AI");
    await expect(opener(page)).toHaveText("");
    const box = await boxOf(opener(page));
    expect(width - box.x - box.width).toBeCloseTo(16, 0);
    expect(height - box.y - box.height).toBeCloseTo(16, 0);
    expect([box.width, box.height]).toEqual([56, 56]);
    const look = await circle(page).evaluate((element) => {
      const style = getComputedStyle(element);
      return { radius: parseFloat(style.borderTopLeftRadius), shadow: style.boxShadow };
    });
    expect(look.radius).toBeGreaterThanOrEqual(28);
    expect(look.shadow).not.toBe("none");
  }
  expect(await extraOf(page)).toBe(0);

  // Also on a list that is reached without a reload.
  await page.getByRole("contentinfo").getByRole("link", { name: "Privacy" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Privacy");
  await expect(opener(page)).toHaveCount(0);
  await page.getByRole("link", { name: "All events" }).click();
  await expect(opener(page)).toBeVisible();
});

test("everything is entered in the panel", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const sent = await open(page, [said("One.")]);
  await opener(page).click();
  await expect(opener(page)).toHaveCount(0);
  await expect(panel(page).getByRole("heading", { name: "Ask AI" })).toBeVisible();
  await expect(inPanel(page, "Fold")).toHaveCount(0);
  // Before anything is typed, the visitor learns that a key is needed.
  await expect(keyField(page)).toBeFocused();
  await expect(field(page)).toHaveAttribute("placeholder", "Describe what you want to find…");
  await expect(inPanel(page, "Send")).toBeVisible();
  await expect(inPanel(page, "Save the key")).toBeInViewport({ ratio: 1 });

  await field(page).fill("before the key");
  await field(page).press("Enter");
  await expect(log(page)).toContainText("before the key");
  await expect(log(page)).toContainText("It is sent when your key is saved.");
  await expect(next(page)).toHaveAttribute("placeholder", "Ask more…");
  await expect(next(page)).toHaveValue("");
  await expect(keyField(page)).toBeFocused();
  expect(sent).toHaveLength(0);

  await save(page);
  await expect(log(page)).toContainText("One.");
  expect(sent.map(askedOf)).toEqual(["before the key"]);
  await expect(next(page)).toBeFocused();

  await inPanel(page, "Close").click();
  await expect(opener(page)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(next(page)).toBeFocused();
  await inPanel(page, "New conversation").click();
  await expect(field(page)).toBeFocused();
  await expect(field(page)).toHaveAttribute("placeholder", "Describe what you want to find…");
  await field(page).press("Escape");
  await expect(opener(page)).toBeFocused();

  // On a narrow screen a field would bring up the keyboard over the panel.
  await page.setViewportSize({ width: 390, height: 844 });
  await opener(page).click();
  await expect(panel(page)).toBeFocused();
});

test("the form of the key is short and ends with its button", async ({ page }) => {
  await open(page);
  await opener(page).click();
  const form = panel(page).locator("form").filter({ has: page.getByLabel("Your Gemini API key") });
  await expect(form.locator(":scope > :last-child")).toHaveText("Save the key");
  const freeKey = form.getByText(
    "With a free key, people at Google may read or hear your questions; the EEA, Switzerland and the UK have other rules.",
  );
  await expect(freeKey).toBeVisible();
  expect((await boxOf(freeKey)).y).toBeLessThan((await boxOf(inPanel(page, "Save the key"))).y);
  await expect(form.getByRole("combobox", { name: "Model" })).toBeVisible();
  await expect(ageBox(page)).toBeVisible();
  const facts = form.getByText("The key goes only to Google.");
  await expect(facts).toBeHidden();
  // What is not needed to decide stands behind "More".
  await expect(form).not.toContainText("To ask, you need");
  await expect(form.getByText(declineSaving)).toBeHidden();
  // Closed, it still describes the field to a screen reader.
  await expect(keyField(page)).toHaveAccessibleDescription(declineSaving);
  // The button stands at the right edge of the form.
  const [outer, save] = [await boxOf(form), await boxOf(inPanel(page, "Save the key"))];
  expect(outer.x + outer.width - (save.x + save.width)).toBeLessThanOrEqual(14);
  await form.getByText("More", { exact: true }).click();
  await expect(facts).toBeVisible();
  await expect(form.getByText("The key is kept only while this page is open")).toBeVisible();
});

const tabs = (page: Page) => panel(page).getByRole("tablist", { name: "Conversations" }).getByRole("tab");
const tab = (page: Page, name: string) => panel(page).getByRole("tab", { name: new RegExp(`^${name}`) });
const closeOf = (page: Page, title: string) => inPanel(page, `Close conversation: ${title}`);

test("conversations stand in tabs, and an answer lands in its own", async ({ page }) => {
  const later = held();
  const sent = await open(page, [said("One."), later.answer, said("Three.")]);
  await askFirst(page, "first");
  await expect(log(page)).toContainText("One.");
  // One conversation needs no tabs.
  await expect(panel(page).getByRole("tablist")).toHaveCount(0);

  await inPanel(page, "New conversation").click();
  await expect(tabs(page)).toHaveCount(2);
  await expect(tab(page, "Conversation 2")).toHaveAttribute("aria-selected", "true");
  await expect(log(page)).toBeEmpty();
  await expect(field(page)).toBeFocused();
  // An empty one is not doubled.
  await inPanel(page, "New conversation").click();
  await expect(tabs(page)).toHaveCount(2);

  await ask(page, "second");
  await expect(tab(page, "second")).toHaveAccessibleName(/^second ?, thinking$/);
  await next(page).fill("half of the second");
  await tab(page, "first").click();
  await expect(log(page)).toContainText("One.");
  await expect(log(page)).not.toContainText("second");
  await expect(next(page)).toHaveValue("");
  // Another conversation waits, which holds this one back in nothing.
  await expect(inPanel(page, "Send")).toHaveAttribute("aria-disabled", "false");

  later.release(said("Two."));
  await expect(tab(page, "second")).toHaveAccessibleName(/^second ?, answer ready$/);
  await expect(log(page)).not.toContainText("Two.");
  await askNext(page, "third");
  await expect(log(page)).toContainText("Three.");
  expect(sent[2]!.input[0]!.content.at(-1)!.text).toBe("first");
  expect(markOf(sent[2]!)).toBe(markOf(sent[0]!));
  expect(markOf(sent[1]!)).not.toBe(markOf(sent[0]!));

  await tab(page, "second").click();
  await expect(log(page)).toContainText("Two.");
  await expect(log(page)).not.toContainText("Three.");
  await expect(tab(page, "second")).toHaveAccessibleName("second");
  await expect(next(page)).toHaveValue("half of the second");
  await expect(panel(page).getByRole("tabpanel", { name: "second" })).toContainText("Two.");
  expect(await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }]))).not.toContain("second");
});

test("the tabs work from the keyboard, and one can be closed", async ({ page }) => {
  const later = held();
  const sent = await open(page, [said("One."), later.answer]);
  await askFirst(page, "first");
  await expect(log(page)).toContainText("One.");
  await inPanel(page, "New conversation").click();
  await ask(page, "second");
  await inPanel(page, "New conversation").click();
  await expect(tabs(page)).toHaveCount(3);

  // Only the selected tab is a stop of the Tab key; the arrows move between them and go round.
  await expect(tabs(page).nth(2)).toHaveAttribute("tabindex", "0");
  await expect(tabs(page).nth(0)).toHaveAttribute("tabindex", "-1");
  await tabs(page).nth(2).focus();
  for (const [key, at] of [["ArrowRight", 0], ["ArrowLeft", 2], ["Home", 0], ["End", 2], ["ArrowLeft", 1]] as const) {
    await page.keyboard.press(key);
    await expect(tabs(page).nth(at)).toBeFocused();
    await expect(tabs(page).nth(at)).toHaveAttribute("aria-selected", "true");
  }

  // Closed while its answer is awaited: the answer comes nowhere.
  await page.keyboard.press("Delete");
  await expect(tabs(page)).toHaveCount(2);
  await expect(tabs(page).nth(1)).toBeFocused();
  later.release(said("Too late."));
  await expect(panel(page)).not.toContainText("Too late.");
  expect(sent).toHaveLength(2);

  await closeOf(page, "Conversation 3").click();
  await expect(panel(page).getByRole("tablist")).toHaveCount(0);
  await expect(log(page)).toContainText("One.");
  await expect(next(page)).toBeFocused();
});

test("each tab is closed by the button it holds", async ({ page }) => {
  await open(page, [said("One."), said("Two.")]);
  await askFirst(page, "first");
  await expect(log(page)).toContainText("One.");
  await inPanel(page, "New conversation").click();
  await ask(page, "second");
  await expect(log(page)).toContainText("Two.");
  await inPanel(page, "New conversation").click();
  await tab(page, "second").click();
  await next(page).fill("half typed");

  await expect(inPanel(page, "Close tab")).toHaveCount(0);
  for (const title of ["first", "second", "Conversation 3"]) {
    const held = panel(page).locator("[data-tab]").filter({ has: page.getByRole("tab", { name: new RegExp(`^${title}`) }) });
    await expect(held.getByRole("button", { name: `Close conversation: ${title}`, exact: true })).toBeVisible();
  }

  // Another than the shown one: the shown one stays as it was.
  await closeOf(page, "first").click();
  await expect(tabs(page)).toHaveCount(2);
  await expect(tab(page, "second")).toHaveAttribute("aria-selected", "true");
  await expect(next(page)).toHaveValue("half typed");
  await expect(tab(page, "second")).toBeFocused();

  // The shown one: its neighbour is shown, and one conversation needs no tabs.
  await closeOf(page, "second").click();
  await expect(panel(page).getByRole("tablist")).toHaveCount(0);
  await expect(log(page)).toBeEmpty();
  await expect(field(page)).toBeFocused();
});

test("questions that wait for the key go out each in its tab", async ({ page }) => {
  const sent = await open(page, [said("Answer."), said("Answer.")]);
  await ask(page, "first");
  await inPanel(page, "New conversation").click();
  await ask(page, "second");
  await save(page);
  await expect(log(page)).toContainText("Answer.");
  await tab(page, "first").click();
  await expect(log(page)).toContainText("Answer.");
  expect(sent.map(askedOf).sort()).toEqual(["first", "second"]);
});

test("a late refusal leaves the question that is being typed", async ({ page }) => {
  const refusal = held();
  await open(page, [refusal.answer]);
  await askFirst(page);
  await next(page).fill("half a question");
  refusal.release({ status: 401 });
  await expect(keyField(page)).toBeVisible();
  await expect(next(page)).toBeFocused();
  await expect(next(page)).toHaveValue("half a question");
});

test("a refusal of an old key leaves the question to be asked again", async ({ page }) => {
  const [first, second] = [held(), held()];
  const sent = await open(page, [first.answer, second.answer, said("One."), said("Two.")]);
  await askFirst(page, "first");
  await inPanel(page, "New conversation").click();
  await ask(page, "second");
  first.release({ status: 401 });
  await expect(keyField(page)).toBeVisible();
  await save(page, "made-up-key-for-tests-0002");
  await tab(page, "first").click();
  await expect(log(page)).toContainText("One.");
  second.release({ status: 401 });
  await tab(page, "second").click();
  await expect(log(page)).toContainText("Google refused the key that this question went with.");
  await expect(keyField(page)).toHaveCount(0);
  await inPanel(page, "Ask again").click();
  await expect(log(page)).toContainText("Two.");
  expect(sent).toHaveLength(4);
});

test("an answer in another conversation is told by what it is", async ({ page }) => {
  const [first, second] = [held(), held()];
  await open(page, [first.answer, second.answer]);
  await askFirst(page, "first");
  await inPanel(page, "New conversation").click();
  await ask(page, "second");
  await inPanel(page, "New conversation").click();
  const live = panel(page).locator('p.sr-only[aria-live="polite"]');
  first.release({ status: 500 });
  await expect(tab(page, "first")).toHaveAccessibleName(/^first ?, no answer$/);
  await expect(live).toHaveText("No answer in another conversation (1: first).");
  await expect(tab(page, "first")).not.toContainText("●");
  second.release(said("Two."));
  await expect(tab(page, "second")).toHaveAccessibleName(/^second ?, answer ready$/);
  await expect(live).toHaveText("An answer is ready in another conversation (2: second).");
  // Closing the newest one does not tell of an older answer again.
  await closeOf(page, "second").click();
  await expect(live).toBeEmpty();

  // Delete closes the shown conversation only from a tab, not from the button of another.
  await closeOf(page, "first").focus();
  await page.keyboard.press("Delete");
  await expect(tabs(page)).toHaveCount(2);
});

test("the button covers nothing", async ({ page }) => {
  const countries = "RS DE JP AT FR IT ES NL BE PL CZ SE NO DK FI PT GR HR SI HU RO BG CH GB IE US CA BR IN CN".split(" ");
  const many = countries.map((country, i) =>
    event(`Talk ${String(i + 1).padStart(2, "0")}`, { startsAt: day(i + 1), country, description: "What it is about." }),
  );
  await open(page, [], "", many);
  const toEnd = () => page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const privacy = page.getByRole("contentinfo").getByRole("link", { name: "Privacy" });
  const aboveTheButton = async (part: ReturnType<Page["locator"]>) => {
    const box = await boxOf(part);
    expect(box.y + box.height).toBeLessThanOrEqual((await boxOf(opener(page))).y);
  };

  // At the end of the scroll.
  for (const width of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 700 });
    await toEnd();
    await aboveTheButton(privacy);
    const floating = await boxOf(opener(page));
    for (const part of [
      page.getByRole("button", { name: "Last", exact: true }),
      page.getByRole("button", { name: "Next", exact: true }),
      page.getByRole("button", { name: "Details: Talk 10" }),
      page.getByRole("region", { name: "Sources" }).getByRole("heading"),
    ]) {
      expect(apart(floating, await boxOf(part))).toBe(true);
    }
  }

  // The bar of the filters of a narrow screen stays at the bottom, and the button stands above it.
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 600 });
    await page.evaluate(() => window.scrollTo(0, 0));
    const filters = page.getByRole("button", { name: /^Filters/ });
    await filters.click();
    // Long enough for the bar to stick.
    await page.locator("#filters").getByRole("button", { name: "Place" }).click();
    await page.locator("#filters").evaluate((element) => element.scrollIntoView());
    const bar = await boxOf(page.getByRole("button", { name: "Show 30 events" }).locator(".."));
    expect(bar.y + bar.height).toBeCloseTo(600, 0);
    const floating = await boxOf(opener(page));
    expect(floating.y + floating.height).toBeLessThanOrEqual(bar.y);
    await toEnd();
    await aboveTheButton(privacy);
    await filters.click();
  }

  // An open menu of a column lies over the button.
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.getByLabel("Filter and sort Place", { exact: true }).click();
  const menu = page.locator("details[open] .menu");
  await expect(menu).toBeVisible();
  const [list, floating] = [await boxOf(menu), await boxOf(opener(page))];
  expect(apart(list, floating)).toBe(false);
  const x = (Math.max(list.x, floating.x) + Math.min(list.x + list.width, floating.x + floating.width)) / 2;
  const y = (Math.max(list.y, floating.y) + Math.min(list.y + list.height, floating.y + floating.height)) / 2;
  expect(await menu.evaluate((element, [x, y]) => element.contains(document.elementFromPoint(x!, y!)), [x, y])).toBe(true);
});

test("the panel and the list", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const many = Array.from({ length: 30 }, (_, i) =>
    event(`Talk ${String(i + 1).padStart(2, "0")}`, { startsAt: day(i + 1), topics: [i % 2 ? "ai" : "software"] }),
  );
  await open(page, [said("Here.")], "", many);
  await askFirst(page);
  await expect(log(page)).toContainText("Here.");
  await expect(page.getByRole("complementary", { name: "Ask AI" })).toBeVisible();
  await expect(panel(page)).not.toHaveAttribute("aria-modal");

  // A header filter still opens, and its menu is not under the panel.
  const menu = page.locator("details[open] .menu");
  const edge = async () => (await panel(page).boundingBox())!.x;
  for (const column of ["Event", "Topics"]) {
    await page.getByLabel(`Filter and sort ${column}`, { exact: true }).click();
    await expect(menu).toBeVisible();
    const box = (await menu.boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(await edge());
  }
  await page.getByRole("group", { name: "Topic" }).getByLabel("AI & data").check();
  await expect(titles(page)).toHaveCount(15);
  await page.getByRole("heading", { level: 1 }).click();

  // Scrolled far down, it is still all of the right side, above the headers of the table.
  await page.mouse.move(300, 400);
  await page.mouse.wheel(0, 2000);
  await expect(titles(page).first()).not.toBeInViewport();
  const onScreen = (await panel(page).boundingBox())!;
  expect([onScreen.y, onScreen.height]).toEqual([0, 800]);
  const covered = await panel(page).evaluate((element) => {
    const { left, width, height } = element.getBoundingClientRect();
    return [2, 20, 60, height / 2, height - 2].every((y) =>
      element.contains(document.elementFromPoint(left + width / 2, y)),
    );
  });
  expect(covered).toBe(true);

  // From 1700 px the page leaves the panel its own space.
  await page.setViewportSize({ width: 1700, height: 900 });
  for (const part of [page.locator("main table"), page.getByRole("combobox", { name: "Theme" })]) {
    const box = (await part.boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(await edge());
  }
  expect(await extraOf(page)).toBe(0);

  // Below 1024 px it fills the screen and is modal.
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole("dialog", { name: "Ask AI" })).toHaveAttribute("aria-modal", "true");
  expect(await panel(page).boundingBox()).toEqual({ x: 0, y: 0, width: 390, height: 844 });
  expect(await extraOf(page)).toBe(0);
  const theme = page.getByRole("combobox", { name: "Theme", includeHidden: true });
  await theme.evaluate((element: HTMLElement) => element.focus());
  await expect(theme).not.toBeFocused();

  await page.setViewportSize({ width: 1024, height: 800 });
  await expect(panel(page)).not.toHaveAttribute("aria-modal");
  await theme.focus();
  await expect(theme).toBeFocused();

  // Narrowed while the focus is in the list, it takes the focus, so that Esc works.
  await page.getByRole("searchbox", { name: "Search events" }).focus();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole("dialog", { name: "Ask AI" })).toBeVisible();
  await expect.poll(() => panel(page).evaluate((element) => element.contains(document.activeElement))).toBe(true);
  await page.keyboard.press("Escape");
  await expect(panel(page)).toHaveCount(0);
  await expect(opener(page)).toBeFocused();
});

test("stop", async ({ page }) => {
  const answers = [held(), held(), held()];
  let failed = 0;
  page.on("requestfailed", (request) => void (request.url().includes(google) && failed++));
  const sent = await open(page, answers.map(({ answer }) => answer));

  await askFirst(page, "to be stopped");
  await inPanel(page, "Stop").click();
  await expect(log(page)).toContainText("Stopped.");
  await expect(next(page)).toBeFocused();
  await expect.poll(() => failed).toBe(1);
  answers[0]!.release(picks(1));

  await askNext(page, "to be left");
  await expect(log(page)).toContainText("Thinking…");
  await expect.poll(() => sent.length).toBe(2);
  await inPanel(page, "New conversation").click();
  await expect(log(page)).toBeEmpty();
  // It goes on in its tab, until that is closed.
  expect(failed).toBe(1);
  await tab(page, "to be stopped").click();
  await closeOf(page, "to be stopped").click();
  await expect.poll(() => failed).toBe(2);
  answers[1]!.release(picks(2));
  await expect(log(page)).toBeEmpty();

  await ask(page, "without a key");
  await expect(log(page)).toContainText("Thinking…");
  await expect.poll(() => sent.length).toBe(3);
  await inPanel(page, "Remove the key").click();
  await expect(keyField(page)).toBeVisible();
  await expect.poll(() => failed).toBe(3);
  answers[2]!.release(picks(3));

  await page.waitForTimeout(500);
  await expect(log(page)).not.toContainText("Look at these.");
  await expect(log(page).getByText("Stopped.")).toHaveCount(1);
  await expect(titles(page)).toHaveText(all);
  expect(await address(page)).toBe("");
});

test("closing keeps the conversation", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page, [picks(1)]);
  await askFirst(page, "remember me");
  await expect(log(page)).toContainText("Look at these.");
  const there = async () => {
    await expect(log(page)).toContainText("remember me");
    await expect(log(page)).toContainText("Look at these.");
  };

  // Esc outside the panel leaves it.
  await page.getByRole("searchbox", { name: "Search events" }).press("Escape");
  await expect(panel(page)).toBeVisible();

  await next(page).press("Escape");
  await expect(panel(page)).toHaveCount(0);
  await expect(opener(page)).toBeFocused();
  await opener(page).click();
  await there();
  await expect(next(page)).toBeFocused();

  await inPanel(page, "Close").click();
  await expect(panel(page)).toHaveCount(0);
  await expect(opener(page)).toBeFocused();
  await opener(page).click();
  await there();

  await page.setViewportSize({ width: 390, height: 844 });
  await inPanel(page, "Show in the list").click();
  await expect(panel(page)).toHaveCount(0);
  await expect(count(page)).toBeFocused();
  await expect(titles(page)).toHaveText(["Rust evening"]);
  await opener(page).click();
  await there();
});

test("picks on the same days", async ({ page }) => {
  const events = [
    event("Three days", { startsAt: day(10), endsAt: day(12) }),
    event("Middle day", { startsAt: day(11) }),
    event("Alone", { startsAt: day(13) }),
    // In the zone of the visitor, which is UTC here, this is already the next day.
    event("Late night", { startsAt: `${day(20)}T23:30:00-05:00` }),
    event("Morning after", { startsAt: day(21) }),
    event("Evening before", { startsAt: day(20) }),
  ];
  await open(page, [picks(1, 2, 3, 4, 5, 6)], "", events);
  await askFirst(page);
  const pick = (title: string) =>
    log(page)
      .getByRole("listitem")
      .filter({ has: page.getByRole("link", { name: `${title} (opens in a new tab)`, exact: false }) });
  await expect(pick("Three days")).toContainText("Same days as Middle day");
  await expect(pick("Middle day")).toContainText("Same days as Three days");
  await expect(pick("Late night")).toContainText("Same days as Morning after");
  await expect(pick("Morning after")).toContainText("Same days as Late night");
  await expect(pick("Alone")).not.toContainText("Same days as");
  await expect(pick("Evening before")).not.toContainText("Same days as");
});

test("a late answer", async ({ page }) => {
  // Wide enough for the pages of the list to stand beside the panel.
  await page.setViewportSize({ width: 1700, height: 900 });
  const many = Array.from({ length: 60 }, (_, i) =>
    event(`Talk ${String(i + 1).padStart(2, "0")}`, { startsAt: day(i + 1), topics: ["ai"] }),
  );
  const first = held();
  const second = held();
  const sent = await open(page, [first.answer, second.answer], "", many);
  const header = (name: string) =>
    page.getByRole("columnheader", { name }).getByRole("button", { name, exact: true });

  await askFirst(page);
  await header("Event").click();
  await button(page, "Next").click();
  const before = [await address(page), await steps(page)];
  first.release(said("Nothing to change."));
  await expect(log(page)).toContainText("Nothing to change.");
  expect([await address(page), await steps(page)]).toEqual(before);

  await askNext(page, "meetups");
  await expect.poll(() => sent.length).toBe(2);
  await header("Event").click();
  await page.getByLabel("Per page").selectOption("50");
  second.release(filtersOf({ kind: "meetup" }));
  await expect(log(page)).toContainText("Filtered.");
  await expect(button(page, "Meetups")).toHaveAttribute("aria-pressed", "true");
  expect(await address(page)).toBe("?kind=meetup&sort=title&dir=desc&size=50");
});

test("while the answer is awaited", async ({ page }) => {
  const answer = held();
  const sent = await open(page, [answer.answer, said("Second.")]);
  await askFirst(page, "a slow one");
  await expect(log(page)).toContainText("a slow one");
  await expect(log(page)).toContainText("Thinking…");
  await expect(log(page)).toContainText("An answer can take up to a minute.");
  await expect(inPanel(page, "Stop")).toBeVisible();
  // Nothing that looks as if it sends can be pressed.
  await expect(opener(page)).toHaveCount(0);
  await expect(inPanel(page, "Send")).toBeDisabled();
  await expect(next(page)).toBeEditable();

  await askNext(page, "too early");
  await expect(next(page)).toHaveValue("too early");
  await page.waitForTimeout(300);
  expect(sent).toHaveLength(1);

  answer.release(said("First."));
  await expect(log(page)).toContainText("First.");
  await expect(log(page)).not.toContainText("Thinking…");
  await expect(inPanel(page, "Send")).toBeEnabled();
  await next(page).press("Enter");
  await expect(log(page)).toContainText("Second.");
  await expect(next(page)).toHaveValue("");
});

/** A faded button can still be pressed: it takes the press and does nothing with it. */
async function pressFaded(page: Page, button: ReturnType<Page["getByRole"]>, into: ReturnType<Page["getByRole"]>) {
  await into.fill("kept");
  await expect(button).toHaveAttribute("aria-disabled", "true");
  await button.click({ force: true });
  await expect(into).toHaveValue("kept");
  await page.waitForTimeout(300);
}

for (const width of [1280, 390]) {
  test(`a press on "Send" keeps the focus at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    const sent = await open(page, [said("One."), held().answer]);
    await askFirst(page);
    await expect(log(page)).toContainText("One.");
    const send = inPanel(page, "Send");
    await next(page).fill("clicked");
    await send.click();
    await expect(log(page)).toContainText("Thinking…");
    await expect(send).toBeFocused();
    await pressFaded(page, send, next(page));
    expect(sent).toHaveLength(2);
    await page.keyboard.press("Escape");
    await expect(panel(page)).toHaveCount(0);
  });
}

test("an answer behind a closed panel", async ({ page }) => {
  const [first, second, third] = [held(), held(), held()];
  const sent = await open(page, [first.answer, second.answer, third.answer]);
  const announced = page.locator("span[aria-live]");
  await askFirst(page, "behind the button");
  // While the panel is there, it says this itself.
  await expect(announced).toHaveText("");
  await inPanel(page, "Close").click();
  await expect(opener(page)).toHaveAccessibleName("Ask AI · Thinking…");
  await expect(opener(page)).toBeInViewport();
  await expectState(page, "Thinking…", 1);
  await expect(announced).toHaveText("Thinking…");
  await expect(count(page)).toHaveCount(1);
  await expect(page.locator("output")).toHaveCount(0);
  first.release(said("Behind the button."));
  await expect(opener(page)).toHaveAccessibleName("Ask AI · Answer ready");
  await expectState(page, "Answer ready", 0);
  await expect(announced).toHaveText("Answer ready");
  await opener(page).click();
  await expect(log(page)).toContainText("behind the button");
  await expect(log(page)).toContainText("Behind the button.");

  await askNext(page, "on a phone");
  await expect.poll(() => sent.length).toBe(2);
  await page.setViewportSize({ width: 390, height: 844 });
  await inPanel(page, "Close").click();
  // There too the state is seen, not only said.
  await expect(opener(page)).toHaveAccessibleName("Ask AI · Thinking…");
  await expectState(page, "Thinking…", 1);
  second.release(said("On a phone."));
  await expect(opener(page)).toHaveAccessibleName("Ask AI · Answer ready");
  await expectState(page, "Answer ready", 0);
  await opener(page).click();
  await expect(log(page)).toContainText("On a phone.");
  await inPanel(page, "Close").click();
  await expect(opener(page)).toHaveAccessibleName("Ask AI");
  await expect(stateTag(page)).toHaveCount(0);

  await opener(page).click();
  await askNext(page, "to fail");
  await expect.poll(() => sent.length).toBe(3);
  await inPanel(page, "Close").click();
  third.release({ status: 500 });
  await expect(opener(page)).toHaveAccessibleName("Ask AI · No answer");
  await expectState(page, "No answer", 0);
});

/** The state is in words in a tag left of the circle, which stays a circle. Only thinking turns a ring. */
async function expectState(page: Page, words: string, rings: number) {
  await expect(opener(page)).toHaveAttribute("title", `Ask AI · ${words}`);
  await expect(stateTag(page)).toHaveText(words);
  await expect(stateTag(page)).toBeVisible();
  await expect(opener(page).locator(".animate-spin")).toHaveCount(rings);
  const [tag, round] = [await boxOf(stateTag(page)), await boxOf(circle(page))];
  expect([round.width, round.height]).toEqual([56, 56]);
  expect(tag.x).toBeGreaterThanOrEqual(0);
  expect(tag.x + tag.width).toBeLessThan(round.x);
}

test("an answer that takes too long", async ({ page }) => {
  await page.clock.install();
  const never = held();
  const sent = await open(page, [never.answer, said("In time.")]);
  await askFirst(page, "a long one");
  await expect.poll(() => sent.length).toBe(1);
  await page.clock.runFor(55_000);
  await expect(log(page)).toContainText("Thinking…");
  // Something moves also without motion, and a screen reader is not told every second.
  await expect(log(page).getByText(/^5[4-9] s$/)).toHaveAttribute("aria-hidden", "true");
  await page.clock.runFor(6_000);
  await expect(log(page)).toContainText("Google took too long to answer.");
  await expect(log(page)).toContainText("a long one");
  expect(sent).toHaveLength(1);

  await inPanel(page, "Ask again").click();
  await expect(log(page)).toContainText("In time.");
  await expect(log(page).getByText("a long one")).toHaveCount(1);
  expect(sent).toHaveLength(2);
  expect(sent[1]!.input).toHaveLength(1);
  expect(askedOf(sent[1]!)).toBe("a long one");
});

test("every reason has its words", async ({ page }) => {
  const theirs = "WORDS-OF-GOOGLE";
  const error = (status: number, code: string, message = theirs): Answer => ({
    status,
    body: { error: { code, message } },
  });
  const reasons: [Answer, string][] = [
    ["offline", "No connection to Google."],
    [error(503, "unavailable"), "Google is busy."],
    [error(429, "quota_exceeded"), "The day's limit of your key is used up."],
    [error(400, "failed_precondition", `Turn on billing. ${theirs}`), "Google asks for billing where you are."],
    [error(500, "internal"), "Google could not answer. Try again later."],
    [{ text: `${theirs} is not JSON` }, "The answer could not be read."],
  ];
  // A busy Google is asked twice, so it has to be busy both times.
  const answers = reasons.flatMap(([answer, words]) => (words === "Google is busy." ? [answer, answer] : [answer]));
  const sent = await open(page, answers);
  for (const [i, [, words]] of reasons.entries()) {
    if (i === 0) await askFirst(page, "question 0");
    else await askNext(page, `question ${i}`);
    await expect(log(page)).toContainText(words, { timeout: 10_000 });
    await expect(panel(page)).not.toContainText(theirs);
    await expect(panel(page)).not.toContainText("Turn on billing");
    await expect(keyField(page)).toHaveCount(0);
  }
  await expect(titles(page)).toHaveText(all);
  // What had no answer is no part of the conversation.
  expect(sent.map((body) => body.input.length)).toEqual(answers.map(() => 1));
});

test("a busy Google is asked once more, and the answer is shown", async ({ page }) => {
  const sent = await open(page, [{ status: 503 }, said("Second time.")]);
  await askFirst(page, "question");
  await expect(log(page)).toContainText("Second time.", { timeout: 10_000 });
  await expect(panel(page)).not.toContainText("Google is busy.");
  expect(sent).toHaveLength(2);
  expect(sent[1]).toEqual(sent[0]);
});

test("a key that is not taken", async ({ page }) => {
  const sent = await open(page, [{ status: 403 }]);
  await ask(page, "question");
  const stays = async (words: string) => {
    await inPanel(page, "Save the key").click();
    await expect(panel(page).getByRole("alert")).toContainText(words);
    await expect(keyField(page)).toBeVisible();
    await expect(inPanel(page, "Remove the key")).toHaveCount(0);
  };
  await ageBox(page).check();
  for (const wrong of ["too-short-to-be-one", "a made-up key with spaces in it"]) {
    await keyField(page).fill(wrong);
    expect(await page.content()).not.toContain(wrong);
    await stays("20 to 200 characters, without spaces");
  }
  await keyField(page).fill(madeKey);
  await ageBox(page).uncheck();
  await stays("Tick the box");
  expect(sent).toHaveLength(0);

  await save(page);
  await expect(log(page)).toContainText("Google refused the key.");
  await expect(keyField(page)).toHaveValue("");
  await expect(inPanel(page, "Remove the key")).toHaveCount(0);
  await askFirstAgain(page);
  expect(sent).toHaveLength(1);
});

/** Without a key, a further question waits in the form too. */
async function askFirstAgain(page: Page) {
  await ask(page, "another question");
  await expect(keyField(page)).toBeVisible();
  await expect(panel(page)).toContainText("another question");
}

test("a follow-up and a new conversation", async ({ page }) => {
  await page.addInitScript(() => {
    const marks: string[] = [];
    const real = crypto.randomUUID.bind(crypto);
    Object.assign(window, { marks });
    crypto.randomUUID = (() => {
      const mark = real();
      marks.push(mark);
      return mark;
    }) as typeof crypto.randomUUID;
  });
  const sent = await open(page, [picks(1), said("Closer."), said("Anew.")]);
  await askFirst(page, "first");
  await expect(log(page)).toContainText("Look at these.");
  await askNext(page, "closer");
  await expect(log(page)).toContainText("Closer.");

  expect(sent[1]!.input.map(({ type }) => type)).toEqual(["user_input", "model_output", "user_input"]);
  expect(sent[1]!.input[0]!.content.at(-1)!.text).toBe("first");
  expect(sent[1]!.input[1]!.content[0]!.text).toContain("Look at these.");
  expect(markOf(sent[1]!)).toBe(markOf(sent[0]!));

  await inPanel(page, "New conversation").click();
  await expect(log(page)).toBeEmpty();
  await expect(field(page)).toBeFocused();
  await ask(page, "anew");
  await expect(log(page)).toContainText("Anew.");
  expect(sent[2]!.input).toHaveLength(1);
  expect(markOf(sent[2]!)).not.toBe(markOf(sent[0]!));
  const marks = await page.evaluate(() => (window as unknown as { marks: string[] }).marks);
  expect(marks).toEqual(expect.arrayContaining([markOf(sent[0]!), markOf(sent[2]!)]));
});

test("an answer that takes all filters off", async ({ page }) => {
  await open(page, [said("As it is."), filtersOf({})], "?kind=conference&topic=ai");
  await expect(titles(page)).toHaveText(["Cloud summit"]);
  const before = await steps(page);
  await askFirst(page);
  await expect(log(page)).toContainText("As it is.");
  expect([await address(page), await steps(page)]).toEqual(["?kind=conference&topic=ai", before]);
  await expect(log(page)).not.toContainText(listShows);

  await askNext(page, "show all");
  await expect(titles(page)).toHaveText(all);
  expect(await address(page)).toBe("");
  await page.goBack();
  await expect(titles(page)).toHaveText(["Cloud summit"]);
  expect(await address(page)).toBe("?kind=conference&topic=ai");
});

test("the form of a removed key comes into view", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 640 });
  await open(page, [picks(1, 2, 3, 4)]);
  await askFirst(page);
  await expect(log(page)).toContainText("Look at these.");
  await inPanel(page, "Remove the key").click();
  await expect(keyField(page)).toBeInViewport();
  // The form from its first line.
  await expect(panel(page).getByRole("link", { name: "Get one in Google AI Studio" })).toBeInViewport();
});

test("the privacy page says what happens", async ({ page }) => {
  await page.goto("./privacy/");
  const text = page.getByRole("main");
  for (const words of [
    declineSaving,
    "In the European Economic Area, Switzerland and the United Kingdom Google does not use your questions and " +
      "answers to improve its products, but it still keeps them for a limited time to detect misuse, and its staff " +
      "may look at what is flagged.",
    "is gone when you reload or close the page.",
    "forgets it in this tab and removes the copy saved on your device.",
    "it is gone when you reload or close the page, or go to another page of this site.",
    "are counted in your time zone, which what is sent can show.",
    "such as your IP address and your browser.",
    "the name of the model that answers.",
    "When Google is busy, the same question is sent once more after a few seconds.",
    "While this site shares its address, the permission that you give for the microphone also covers the other sites " +
      "at this address.",
    "Earlier answers may still repeat it until you close those conversations or reload the page.",
    "With a key of a project with billing Google does not use your questions and answers to improve its products " +
      "either.",
  ]) {
    await expect(text).toContainText(words);
  }
});

test("the picks on screen go with the question", async ({ page }) => {
  const events = [...upcoming, event("Merged talk", { alsoIds: ["its-other-listing"] })];
  const sent = await open(page, [said("Seen.")], "?pick=its-other-listing&topic=security", events);
  await expect(titles(page)).toHaveText(["Merged talk"]);
  await askFirst(page);
  await expect(log(page)).toContainText("Seen.");
  // The events of no topic are not sent, so it is the fifth.
  expect(lastText(sent[0]!)).toContain("Numbers of the events that the list shows as your picks: 5\n");
  expect(lastText(sent[0]!)).toContain("Filters that are on: none");
});

for (const search of ["?past=1", `?pick=${idOf("Old talk")}`]) {
  test(`only upcoming events are sent from ${search}`, async ({ page }) => {
    const sent = await open(page, [said("Seen.")], search);
    await expect(titles(page)).toHaveText(["Old talk"]);
    await askFirst(page);
    await expect(log(page)).toContainText("Seen.");
    expect(listOf(sent[0]!)).toContain("Rust evening");
    expect(listOf(sent[0]!)).not.toContain("Old talk");
  });
}

for (const width of [1280, 390]) {
  test(`the button in every state of the list at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    let answer!: () => void;
    const answered = new Promise<void>((resolve) => (answer = resolve));
    await page.route("**/data/events.json", async (route) => {
      await answered;
      await route.fulfill({ status: 500 });
    });
    const sent = await answerGemini(page, []);
    await page.goto("./");
    const there = async () => {
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Meetups and conferences");
      await expect(page.getByText("Events and books to grow.")).toBeVisible();
      await expect(opener(page)).toBeVisible();
    };
    await expect(count(page)).toHaveText("Loading events…");
    await there();
    await opener(page).click();
    await expect(field(page)).toBeEditable();
    const send = inPanel(page, "Send");
    // Why the question cannot be sent stands by the field.
    await expect(panel(page)).toContainText("The events are not loaded, so nothing can be sent.");
    await field(page).fill("kept");
    await field(page).press("Enter");
    await expect(field(page)).toHaveValue("kept");
    await send.click({ force: true });
    await expect(send).toBeFocused();
    await pressFaded(page, send, field(page));
    await expect(log(page)).toBeEmpty();
    await page.keyboard.press("Escape");
    await expect(opener(page)).toBeFocused();

    answer();
    await expect(page.getByText("The events could not be loaded.")).toBeVisible();
    await there();
    await opener(page).click();
    await expect(field(page)).toHaveValue("kept");
    await expect(send).toHaveAttribute("aria-disabled", "true");
    await page.keyboard.press("Escape");

    await page.unroute("**/data/events.json");
    await serveEvents(page);
    await button(page, "Try again").click();
    await loaded(page);
    await opener(page).click();
    await expect(field(page)).toHaveValue("kept");
    await expect(send).toHaveAttribute("aria-disabled", "false");
    await expect(panel(page)).not.toContainText("The events are not loaded");
    await send.click();
    await expect(log(page)).toContainText("It is sent when your key is saved.");
    expect(sent).toHaveLength(0);
  });
}

/** How many lines of text the field shows, and whether it has more than that. */
const linesOf = (part: ReturnType<Page["locator"]>) =>
  part.evaluate((element) => {
    const style = getComputedStyle(element);
    const inside = element.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
    return { shown: inside / parseFloat(style.lineHeight), scrolls: element.scrollHeight > element.clientHeight };
  });
/** Whether a press of Enter with these marks is left to the field, which then makes a new line. */
const leftToField = (part: ReturnType<Page["locator"]>, marks: { isComposing?: boolean; keyCode?: number }) =>
  part.evaluate(
    (element, init) => element.dispatchEvent(new KeyboardEvent("keydown", { ...init, key: "Enter", bubbles: true, cancelable: true })),
    marks,
  );

for (const width of [1280, 390]) {
  test(`the question takes several lines at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    const sent = await open(page, [said("One."), said("Two.")]);
    await askFirst(page);
    await expect(log(page)).toContainText("One.");
    const box = next(page);
    const send = inPanel(page, "Send");
    await expect(box).toHaveJSProperty("tagName", "TEXTAREA");
    await expect(box).toHaveCSS("resize", "none");
    const bottomsMeet = async () => {
      const [of, by] = [await boxOf(box), await boxOf(send)];
      expect(by.x).toBeGreaterThanOrEqual(of.x + of.width);
      expect(by.y + by.height).toBeCloseTo(of.y + of.height, 0);
    };

    // At rest, two to three lines.
    const rest = await linesOf(box);
    expect(rest.shown).toBeGreaterThanOrEqual(2);
    expect(rest.shown).toBeLessThanOrEqual(3);
    expect(rest.scrolls).toBe(false);
    await bottomsMeet();

    // It grows with its text, up to a limit, and then scrolls.
    await box.fill("line\n".repeat(4) + "line");
    const grown = await linesOf(box);
    expect(grown.shown).toBeCloseTo(5, 0);
    expect(grown.scrolls).toBe(false);
    await bottomsMeet();
    await box.fill("line\n".repeat(30) + "line");
    const most = await linesOf(box);
    expect(most.shown).toBeLessThanOrEqual(8);
    expect(most.scrolls).toBe(true);
    await bottomsMeet();

    // Shift+Enter makes a new line, Enter sends.
    await box.fill("one");
    await box.press("Shift+Enter");
    await box.pressSequentially("two");
    await expect(box).toHaveValue("one\ntwo");
    expect(sent).toHaveLength(1);
    await box.press("Enter");
    await expect(log(page)).toContainText("Two.");
    expect(askedOf(sent[1]!)).toBe("one\ntwo");
    await expect(box).toHaveValue("");
    expect((await linesOf(box)).shown).toBe(rest.shown);
  });
}

test("Enter does not send while an input method composes", async ({ page }) => {
  const sent = await open(page, [said("One.")]);
  await askFirst(page);
  await expect(log(page)).toContainText("One.");
  await next(page).fill("composing");
  expect(await leftToField(next(page), { isComposing: true })).toBe(true);
  // Safari says this of the Enter that ends a composition.
  expect(await leftToField(next(page), { keyCode: 229 })).toBe(true);
  await page.waitForTimeout(300);
  await expect(next(page)).toHaveValue("composing");
  expect(sent).toHaveLength(1);
});

test.describe("on a phone", () => {
  // A finger, and a keyboard on the screen that has no Shift+Enter.
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("Enter makes a new line, and Send sends", async ({ page }) => {
    const sent = await open(page, [said("Sent.")]);
    expect(await page.evaluate(() => window.matchMedia("(pointer: coarse)").matches)).toBe(true);
    await opener(page).click();
    await save(page);
    await field(page).fill("one");
    await field(page).press("Enter");
    await field(page).pressSequentially("two");
    await expect(field(page)).toHaveValue("one\ntwo");
    await expect(log(page)).toBeEmpty();
    await inPanel(page, "Send").click();
    await expect(log(page)).toContainText("Sent.");
    expect(sent.map(askedOf)).toEqual(["one\ntwo"]);
  });
});

test("an answer to something else leaves the list and keeps its lines", async ({ page }) => {
  const reply = "A plan, roughly:\n\nDay one: travel.\nDay two: the talks.";
  await open(page, [said(reply)], "?topic=ai");
  await askFirst(page, "how would I get to Berlin?");
  const answer = log(page).getByText("A plan, roughly:");
  await expect(answer).toHaveText(reply, { useInnerText: true });
  expect(await address(page)).toBe("?topic=ai");
  await expect(log(page)).not.toContainText(listShows);
  await expect(log(page).getByRole("listitem")).toHaveCount(0);
});

test("the visitor chooses the model", async ({ page }) => {
  const sent = await open(page, [said("One."), said("Two."), said("Three.")]);
  const keyForm = panel(page).locator("form").filter({ has: page.getByLabel("Your Gemini API key") });
  const inForm = keyForm.getByRole("combobox", { name: "Model" });
  await opener(page).click();

  // In the form of the key while there is none.
  await expect(modelSelect(page)).toHaveCount(1);
  await expect(inForm).toHaveValue("gemini-3.5-flash-lite");
  await expect(inForm.locator("option")).toHaveText([
    "gemini-3.5-flash-lite (default)",
    "gemini-3.8-flash",
    "gemini-helium",
    "gemini-4-carbon (paid key)",
    "gemini-4-neon (paid key)",
  ]);
  // Nothing is said of other models until one is chosen.
  await expect(panel(page).getByText(modelHint)).toHaveCount(0);
  await inForm.selectOption("gemini-3.8-flash");
  await expect(inForm).toHaveAccessibleDescription(modelHint);
  await askFirst(page, "first");
  await expect(log(page)).toContainText("One.");

  // In the lower part once there is one.
  await expect(keyField(page)).toHaveCount(0);
  await expect(modelSelect(page)).toHaveCount(1);
  await expect(modelSelect(page)).toHaveValue("gemini-3.8-flash");
  await expect(modelSelect(page)).toHaveAccessibleDescription(modelHint);
  await expect(panel(page).getByText(modelHint)).toBeVisible();
  expect((await boxOf(modelSelect(page))).y).toBeGreaterThan((await boxOf(next(page))).y);
  await modelSelect(page).selectOption("gemini-3.5-flash-lite");
  await expect(panel(page).getByText(modelHint)).toHaveCount(0);
  await askNext(page, "second");
  await expect(log(page)).toContainText("Two.");

  // It stays as long as the page does, and nothing keeps it.
  await modelSelect(page).selectOption("gemini-4-neon");
  await inPanel(page, "New conversation").click();
  await inPanel(page, "Close").click();
  await opener(page).click();
  await expect(modelSelect(page)).toHaveValue("gemini-4-neon");
  await ask(page, "third");
  await expect(log(page)).toContainText("Three.");
  await inPanel(page, "Remove the key").click();
  await expect(inForm).toHaveValue("gemini-4-neon");

  expect(sent.map(({ model }) => model)).toEqual(["gemini-3.8-flash", "gemini-3.5-flash-lite", "gemini-4-neon"]);
  expect(sent.map((body) => body.generation_config?.thinking_level)).toEqual(["high", "high", "high"]);
  expect(await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }, document.cookie]))).not.toContain(
    "gemini",
  );
  await page.reload();
  await loaded(page);
  await opener(page).click();
  await expect(modelSelect(page)).toHaveValue("gemini-3.5-flash-lite");
});

test("a model that may not be open to the key", async ({ page }) => {
  const stopped = held();
  await open(page, [
    { status: 500 },
    { status: 404 },
    { status: 429, body: { error: { code: "quota_exceeded" } } },
    "offline",
    stopped.answer,
    { status: 401 },
  ]);
  const lines = log(page).getByText(notOpen);
  await askFirst(page, "with the default");
  await expect(log(page)).toContainText("Google could not answer.");
  await expect(lines).toHaveCount(0);

  await modelSelect(page).selectOption("gemini-4-carbon");
  await askNext(page, "not found");
  await expect(lines).toHaveCount(1);
  expect((await boxOf(lines)).y).toBeLessThan((await boxOf(modelSelect(page))).y);
  await askNext(page, "used up");
  await expect(lines).toHaveCount(2);
  // Nothing about the day is said of a model that the key may have none of.
  await expect(log(page)).toContainText("Google says that a limit of your key is reached.");
  await expect(log(page)).not.toContainText("The day's limit");

  // Not about the model: no connection, a press on "Stop", a refused key.
  await askNext(page, "offline");
  await expect(log(page)).toContainText("No connection to Google.");
  await askNext(page, "to be stopped");
  await inPanel(page, "Stop").click();
  await expect(log(page)).toContainText("Stopped.");
  await askNext(page, "refused");
  await expect(log(page)).toContainText("Google refused the key.");
  await expect(lines).toHaveCount(2);
});

// Google could answer so for a model that a key has no right to.
test("a forbidden answer to another model keeps the key", async ({ page }) => {
  await open(page, [{ status: 403 }]);
  await opener(page).click();
  await modelSelect(page).selectOption("gemini-4-carbon");
  await askFirst(page, "closed to the key");
  await expect(log(page)).toContainText("Google could not answer.");
  await expect(log(page).getByText(notOpen)).toHaveCount(1);
  await expect(inPanel(page, "Remove the key")).toBeVisible();
});

test("another model has two minutes", async ({ page }) => {
  await page.clock.install();
  const never = held();
  const sent = await open(page, [never.answer]);
  await opener(page).click();
  await modelSelect(page).selectOption("gemini-helium");
  await askFirst(page, "a long one");
  await expect(log(page)).toContainText("An answer can take up to two minutes.");
  await expect.poll(() => sent.length).toBe(1);
  await page.clock.runFor(115_000);
  await expect(log(page)).toContainText("Thinking…");
  await page.clock.runFor(6_000);
  await expect(log(page)).toContainText("Google took too long to answer.");
  await expect(log(page)).toContainText(notOpen);
});

test("on a low screen the conversation keeps its room", async ({ page }) => {
  // A phone on its side, where the parts under the conversation take most of the height.
  await page.setViewportSize({ width: 844, height: 390 });
  const sent = await open(page, [said("Here."), said("Again.")]);
  await askFirst(page);
  await expect(log(page)).toContainText("Here.");
  expect((await boxOf(log(page).locator(".."))).height).toBeGreaterThanOrEqual(128);
  await next(page).fill("line\n".repeat(10));
  await inPanel(page, "Send").click();
  await expect(log(page)).toContainText("Again.");
  expect(sent).toHaveLength(2);
  const privacy = panel(page).getByRole("link", { name: /^Privacy/ }).last();
  for (const part of [modelSelect(page), privacy]) {
    await part.scrollIntoViewIfNeeded();
    await expect(part).toBeInViewport({ ratio: 1 });
  }
  expect(await extraOf(page)).toBe(0);
});

test("an empty and a long question", async ({ page }) => {
  const sent = await open(page, [said("Long.")]);
  for (const empty of ["", "   "]) await ask(page, empty);
  await inPanel(page, "Send").click();
  await expect(log(page)).toBeEmpty();
  await expect(field(page)).toHaveAttribute("maxlength", "1000");

  await askFirst(page, "x".repeat(1200));
  await expect(log(page)).toContainText("Long.");
  expect(askedOf(sent[0]!)).toBe("x".repeat(1000));
  await expect(next(page)).toHaveAttribute("maxlength", "1000");
  for (const empty of ["", "   "]) await askNext(page, empty);
  await page.waitForTimeout(300);
  expect(sent).toHaveLength(1);
});

test("the panel on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, [filtersOf({ kind: "conference" })]);
  await askFirst(page);
  await expect(log(page)).toContainText("Filtered.");
  await expect(page.getByRole("dialog", { name: "Ask AI" })).toBeVisible();
  const inside = () => panel(page).evaluate((element) => element.contains(document.activeElement));
  for (const key of ["Tab", "Shift+Tab"]) {
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press(key);
      expect(await inside()).toBe(true);
    }
  }
  await inPanel(page, "Show in the list").click();
  await expect(panel(page)).toHaveCount(0);
  await expect(count(page)).toBeFocused();
  await expect(count(page)).toBeInViewport();
  await expect(titles(page)).toHaveText(["Cloud summit", "Security days"]);
});

test("picks after back", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const sent = await open(page, [picks(1, 3), said("Seen.")]);
  await askFirst(page);
  await expect(titles(page)).toHaveText(["Rust evening", "Cloud summit"]);
  const listed = log(page).getByRole("listitem");
  await page.goBack();
  await expect(titles(page)).toHaveText(all);
  await expect(listed).toHaveCount(2);
  await inPanel(page, "Show in the list").click();
  await expect(panel(page)).toHaveCount(0);
  await expect(titles(page)).toHaveText(all);

  await page.goForward();
  await expect(titles(page)).toHaveText(["Rust evening", "Cloud summit"]);
  await button(page, "Remove AI picks (2)").click();
  await expect(titles(page)).toHaveText(all);
  await opener(page).click();
  await expect(listed).toHaveCount(2);
  await askNext(page, "and now?");
  await expect(log(page)).toContainText("Seen.");
  expect(lastText(sent[1]!)).not.toContain("as your picks");
});

test("the chat beside the details of an event", async ({ page }) => {
  const second = held();
  const third = held();
  await open(page, [picks(1, 3), second.answer, third.answer]);
  await askFirst(page);
  await expect(titles(page)).toHaveText(["Rust evening", "Cloud summit"]);
  const details = page.getByRole("dialog");
  const detailsOf = button(page, "Details: Rust evening");

  // Esc closes the panel of the event alone.
  await detailsOf.click();
  await expect(details).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(details).toHaveCount(0);
  await expect(panel(page)).toBeVisible();
  await expect(detailsOf).toBeFocused();

  // An answer that leaves the list as it is leaves the event open too.
  await askNext(page, "are you sure?");
  await detailsOf.click();
  second.release(picks(1, 3));
  await expect(panel(page)).not.toContainText("Thinking…");
  await expect(details).toBeVisible();
  expect(await address(page)).toContain(`event=${idOf("Rust evening")}`);
  await details.getByRole("button", { name: "Close" }).click();
  await expect(details).toHaveCount(0);

  // One that changes the list closes it, as every change does, and Back brings it back.
  await askNext(page, "something online");
  await detailsOf.click();
  third.release(picks(2));
  await expect(titles(page)).toHaveText(["Model builders"]);
  await expect(details).toHaveCount(0);
  await expect(log(page)).toContainText(listShows);
  await page.goBack();
  await expect(details).toBeVisible();
  await expect(titles(page)).toHaveText(["Rust evening", "Cloud summit"]);
});

for (const width of [390, 1024, 1700]) {
  test(`the details of an event beside the chat at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await open(page, [picks(1, 3)]);
    await askFirst(page);
    await expect(log(page)).toContainText("Look at these.");
    // On a phone the chat fills the screen, and the list is reached from it.
    if (width < 1024) await inPanel(page, "Show in the list").click();
    const detailsOf = button(page, "Details: Rust evening");
    await detailsOf.click();
    const details = page.getByRole("dialog");
    await expect(details.getByRole("button", { name: "Close" })).toBeFocused();
    // The panel of the event lies over the floating button.
    if (width < 1024) {
      const at = await boxOf(page.locator("[data-ask]"));
      expect(
        await details.evaluate(
          (element, [x, y]) => element.contains(document.elementFromPoint(x!, y!)),
          [at.x + at.width / 2, at.y + at.height / 2],
        ),
      ).toBe(true);
    }
    const box = (await details.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeCloseTo(width, 0);
    await page.keyboard.press("Escape");
    await expect(details).toHaveCount(0);
    await expect(detailsOf).toBeFocused();
    await expect(panel(page)).toHaveCount(width < 1024 ? 0 : 1);
    expect(await extraOf(page)).toBe(0);
  });
}

test("screenshots", async ({ page }) => {
  test.skip(!process.env.SHOTS, "Only for looking at the page: SHOTS=1");
  test.setTimeout(90_000);
  const events = [
    event("Rust evening in Niš", { startsAt: day(3), city: "Niš", country: "RS", format: "in-person", topics: ["software"], organizer: "Rustaceans" }),
    event("Model builders meetup", { startsAt: day(12), format: "online", topics: ["ai"] }),
    event("Cloud summit Berlin with a rather long title that takes two lines", { kind: "conference", startsAt: day(50), endsAt: day(52), city: "Berlin", country: "DE", format: "hybrid", topics: ["cloud", "ai"] }),
    event("Security days", { kind: "conference", startsAt: day(51), city: "Vienna", country: "AT", format: "in-person", topics: ["security"] }),
    ...Array.from({ length: 20 }, (_, i) => event(`Community talk ${i + 1}`, { startsAt: day(60 + i), city: "Belgrade", country: "RS", topics: ["software"] })),
  ];
  const answer: Answer = {
    reply:
      "Here are three that fit a backend developer who is moving to security. Check the page of each event for the programme, which the list does not have.",
    picks: [
      { number: 1, why: "An evening close to home for meeting people who write Rust." },
      { number: 3, why: "Two tracks, on cloud and on AI, over three days." },
      { number: 4, why: "A conference on security in the region's reach, on the same days." },
    ],
  };
  const folder = "test-results/shots";
  // A colour that still changes would be caught half way.
  const shot = (name: string) => page.screenshot({ path: `${folder}/${name}.png`, animations: "disabled" });
  const later = held();
  await open(page, [answer, later.answer], "", events);
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 800 });
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      await shot(`closed-${width}-${colorScheme}`);
    }
    await page.emulateMedia({ colorScheme: "light" });
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await shot(`closed-end-${width}`);
    await page.evaluate(() => window.scrollTo(0, 0));
    await opener(page).click();
    await shot(`empty-${width}`);
    await inPanel(page, "Close").click();
  }
  // Asked on a wide screen, so that the focus is where a visitor there would have it.
  await page.setViewportSize({ width: 1280, height: 800 });
  await ask(page, "I am a backend developer who moves to security. What should I go to?");
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 800 });
    await expect(keyField(page)).toBeVisible();
    await shot(`key-${width}`);
    // Below the button of the form, where the choice of the model stands.
    await modelSelect(page).scrollIntoViewIfNeeded();
    await shot(`key-model-${width}`);
  }
  await page.setViewportSize({ width: 1280, height: 800 });
  await save(page);
  await expect(log(page)).toContainText("Here are three");

  for (const width of [390, 1280, 1700]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      await shot(`panel-${width}-${colorScheme}`);
    }
  }
  await page.emulateMedia({ colorScheme: "light" });
  await next(page).fill("Is there anything closer to Niš?\nI can travel on weekends only,\nand not for longer than two days.");
  for (const [width, height] of [
    [1280, 800],
    [390, 844],
    [844, 390],
  ] as const) {
    await page.setViewportSize({ width, height });
    await shot(`question-${width}`);
  }
  await page.setViewportSize({ width: 1280, height: 800 });
  await askNext(page, "Anything closer to Niš?");
  await expect(log(page)).toContainText("Thinking…");
  await shot("waiting-1280");
  await inPanel(page, "Close").click();
  await shot("closed-thinking-1280");
  await page.setViewportSize({ width: 390, height: 844 });
  await shot("closed-thinking-390");
  later.release(said("Nothing closer."));
  await expect(opener(page)).toHaveAccessibleName("Ask AI · Answer ready");
  await shot("closed-ready-390");
});
