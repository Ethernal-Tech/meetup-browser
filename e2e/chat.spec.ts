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
const field = (page: Page) => page.getByRole("textbox", { name: "Describe what you want to find" });
const panel = (page: Page) => page.locator("aside[data-chat]");
const next = (page: Page) => panel(page).getByRole("textbox", { name: "Next question" });
const log = (page: Page) => panel(page).getByRole("log");
const keyField = (page: Page) => panel(page).getByLabel("Your Gemini API key");
const ageBox = (page: Page) => panel(page).getByRole("checkbox", { name: /^I am 18 or older\./ });
const inPanel = (page: Page, name: string | RegExp) => panel(page).getByRole("button", { name, exact: true });
const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name, exact: true });
const showChat = (page: Page) => page.getByRole("button", { name: /^Show chat/ });
const tab = (page: Page) => page.getByRole("button", { name: /^AI chat/ });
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
  await expect(field(page)).toBeEnabled();
  return sent;
}

async function ask(page: Page, question: string) {
  await field(page).fill(question);
  await field(page).press("Enter");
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
    "I am 18 or older. If I am in the EU, the EEA, Switzerland or the United Kingdom, my key belongs to a Google " +
      "project with billing turned on, because Google's terms ask for that there. Google may then charge me for what I use.",
  );
  expect(sent).toHaveLength(0);

  const opened = page.waitForEvent("popup");
  await panel(page).getByRole("link", { name: /privacy/i }).first().click();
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
  await expect(panel(page)).toContainText("The AI can be wrong. Check the event's own page.");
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
  await expect(field(page)).toBeEnabled();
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
  await expect(field(page)).toBeEnabled();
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
  // The field stands right after the introduction, in line with the heading.
  const intro = page.getByText("Find meetups and conferences on technology");
  const asksUnderIntro = async () => {
    const heading = (await page.getByRole("heading", { level: 1 }).boundingBox())!;
    const above = (await intro.boundingBox())!;
    const asking = (await field(page).boundingBox())!;
    expect(asking.x).toBeCloseTo(heading.x, 0);
    expect(asking.y).toBeGreaterThanOrEqual(above.y + above.height);
    expect(asking.y - (above.y + above.height)).toBeLessThanOrEqual(16);
  };
  await asksUnderIntro();
  expect((await page.locator("tbody tr").first().boundingBox())!.y).toBeLessThan(440);
  await expect(panel(page)).toHaveCount(0);
  await expect(showChat(page)).toHaveCount(0);
  await expect(page.getByRole("contentinfo").getByRole("link", { name: "Privacy" })).toHaveAttribute(
    "href",
    "/meetup-browser/privacy/",
  );
  expect(hosts).not.toContain(google);

  await page.setViewportSize({ width: 390, height: 844 });
  await asksUnderIntro();
  expect(await extraOf(page)).toBe(0);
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
  await expect.poll(() => failed).toBe(2);
  answers[1]!.release(picks(2));
  await expect(log(page)).toBeEmpty();

  await askNext(page, "without a key");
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
  await field(page).press("Escape");
  await expect(panel(page)).toBeVisible();

  await next(page).press("Escape");
  await expect(panel(page)).toHaveCount(0);
  await expect(field(page)).toBeFocused();
  await showChat(page).click();
  await there();
  await expect(next(page)).toBeFocused();

  await inPanel(page, "Fold").click();
  await expect(panel(page)).toHaveCount(0);
  await expect(tab(page)).toBeFocused();
  await tab(page).click();
  await there();

  await inPanel(page, "Close").click();
  await expect(field(page)).toBeFocused();
  await showChat(page).click();
  await there();

  await page.setViewportSize({ width: 390, height: 844 });
  await inPanel(page, "Show in the list").click();
  await expect(panel(page)).toHaveCount(0);
  await expect(count(page)).toBeFocused();
  await expect(titles(page)).toHaveText(["Rust evening"]);
  await showChat(page).click();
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
  await expect(button(page, "Ask AI")).toBeDisabled();
  await expect(inPanel(page, "Send")).toBeDisabled();
  await expect(next(page)).toBeEditable();
  await expect(field(page)).toBeEditable();

  await askNext(page, "too early");
  await expect(next(page)).toHaveValue("too early");
  await ask(page, "too early as well");
  await expect(field(page)).toHaveValue("too early as well");
  await page.waitForTimeout(300);
  expect(sent).toHaveLength(1);

  answer.release(said("First."));
  await expect(log(page)).toContainText("First.");
  await expect(log(page)).not.toContainText("Thinking…");
  await expect(button(page, "Ask AI")).toBeEnabled();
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

test('a press on "Ask AI" keeps the focus', async ({ page }) => {
  // Wide enough for the button to stand beside the panel.
  await page.setViewportSize({ width: 1700, height: 900 });
  const sent = await open(page, [said("One."), held().answer]);
  await askFirst(page);
  await expect(log(page)).toContainText("One.");
  const send = button(page, "Ask AI");
  await field(page).fill("clicked");
  await send.click();
  await expect(log(page)).toContainText("Thinking…");
  await expect(send).toBeFocused();
  await pressFaded(page, send, field(page));
  expect(sent).toHaveLength(2);
});

test("an answer behind a folded panel", async ({ page }) => {
  const first = held();
  const second = held();
  const sent = await open(page, [first.answer, second.answer]);
  await askFirst(page, "behind the tab");
  await inPanel(page, "Fold").click();
  await expect(tab(page)).toContainText("Thinking…");
  await expect(tab(page)).toBeInViewport();
  await expect(count(page)).toHaveCount(1);
  first.release(said("Behind the tab."));
  await expect(tab(page)).toContainText("Answer ready");
  await tab(page).click();
  await expect(log(page)).toContainText("behind the tab");
  await expect(log(page)).toContainText("Behind the tab.");

  await askNext(page, "behind the field");
  await expect.poll(() => sent.length).toBe(2);
  await inPanel(page, "Close").click();
  await expect(showChat(page)).toContainText("Thinking…");
  await expect(count(page)).toHaveCount(1);
  await expect(page.locator("output")).toHaveCount(0);
  second.release(said("Behind the field."));
  await expect(showChat(page)).toContainText("Answer ready");
  await showChat(page).click();
  await expect(log(page)).toContainText("behind the field");
  await expect(log(page)).toContainText("Behind the field.");
  await inPanel(page, "Close").click();
  await expect(showChat(page)).not.toContainText("Answer ready");
});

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
  const sent = await open(page, reasons.map(([answer]) => answer));
  for (const [i, [, words]] of reasons.entries()) {
    if (i === 0) await askFirst(page, "question 0");
    else await askNext(page, `question ${i}`);
    await expect(log(page)).toContainText(words);
    await expect(panel(page)).not.toContainText(theirs);
    await expect(panel(page)).not.toContainText("Turn on billing");
    await expect(keyField(page)).toHaveCount(0);
  }
  await expect(titles(page)).toHaveText(all);
  // What had no answer is no part of the conversation.
  expect(sent.map((body) => body.input.length)).toEqual(reasons.map(() => 1));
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
  await expect(next(page)).toBeFocused();
  await askNext(page, "anew");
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
  await expect(panel(page).getByText("To ask, you need your own Gemini API key.")).toBeInViewport();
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

test("the field in every state of the list", async ({ page }) => {
  let answer!: () => void;
  const answered = new Promise<void>((resolve) => (answer = resolve));
  await page.route("**/data/events.json", async (route) => {
    await answered;
    await route.fulfill({ status: 500 });
  });
  await page.goto("./");
  const there = async () => {
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Meetups and conferences");
    await expect(page.getByText("Find meetups and conferences on technology")).toBeVisible();
    await expect(field(page)).toBeVisible();
    await expect(field(page)).toBeDisabled();
  };
  await expect(count(page)).toHaveText("Loading events…");
  await there();
  answer();
  await expect(page.getByText("The events could not be loaded.")).toBeVisible();
  await there();
  await page.unroute("**/data/events.json");
  await serveEvents(page);
  await button(page, "Try again").click();
  await expect(field(page)).toBeEnabled();
});

test("an empty and a long question", async ({ page }) => {
  const sent = await open(page, [said("Long.")]);
  for (const empty of ["", "   "]) await ask(page, empty);
  await button(page, "Ask AI").click();
  await expect(panel(page)).toHaveCount(0);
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
  await showChat(page).click();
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
  const opener = button(page, "Details: Rust evening");

  // Esc closes the panel of the event alone.
  await opener.click();
  await expect(details).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(details).toHaveCount(0);
  await expect(panel(page)).toBeVisible();
  await expect(opener).toBeFocused();

  // An answer that leaves the list as it is leaves the event open too.
  await askNext(page, "are you sure?");
  await opener.click();
  second.release(picks(1, 3));
  await expect(panel(page)).not.toContainText("Thinking…");
  await expect(details).toBeVisible();
  expect(await address(page)).toContain(`event=${idOf("Rust evening")}`);
  await details.getByRole("button", { name: "Close" }).click();
  await expect(details).toHaveCount(0);

  // One that changes the list closes it, as every change does, and Back brings it back.
  await askNext(page, "something online");
  await opener.click();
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
    const opener = button(page, "Details: Rust evening");
    await opener.click();
    const details = page.getByRole("dialog");
    await expect(details.getByRole("button", { name: "Close" })).toBeFocused();
    const box = (await details.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeCloseTo(width, 0);
    await page.keyboard.press("Escape");
    await expect(details).toHaveCount(0);
    await expect(opener).toBeFocused();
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
  await ask(page, "I am a backend developer who moves to security. What should I go to?");
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 800 });
    await expect(keyField(page)).toBeVisible();
    await shot(`key-${width}`);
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
  await page.setViewportSize({ width: 1280, height: 800 });
  await askNext(page, "Anything closer to Niš?");
  await expect(log(page)).toContainText("Thinking…");
  await shot("waiting-1280");
});
