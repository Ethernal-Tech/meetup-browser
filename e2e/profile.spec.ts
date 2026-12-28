// What the visitor says of themselves under "About you". Google is answered by the test.
import { expect, test, type Page } from "@playwright/test";
import { serveEvents } from "./support/events";
import { answerGemini, held, type Answer, type Sent } from "./support/gemini";

test.use({ timezoneId: "UTC" });

const madeKey = "made-up-key-for-tests-0001";
const words = "I write Rust and I am moving to security.";
const kept = "Kept in this browser and sent to Google with each question.";
const readByOthers = "Other sites of the same owner can read and change it.";
const notKept = "Your browser will not keep it, so it is held only until you leave the page.";
const mayStay = "Your browser may still keep it.";
const oldMayStay = "Your browser may still keep the old one.";
const notSaved = "Not saved yet. Only the saved text is sent.";
const forgotten = "Forgotten. It is no longer sent with your questions.";
const mayRepeat = "Earlier answers may still repeat it until you close those conversations or reload the page.";
/** With one conversation there is no tab to close. */
const mayRepeatAlone = "Earlier answers may still repeat it until you reload the page.";

const panel = (page: Page) => page.locator("aside[data-chat]");
const opener = (page: Page) => page.getByRole("button", { name: /^Ask AI($| · )/ });
const inPanel = (page: Page, name: string) => panel(page).getByRole("button", { name, exact: true });
/** By either of its names: it says when a profile is saved. */
const aboutButton = (page: Page) => panel(page).getByRole("button", { name: /^About you( · saved)?$/ });
const profile = (page: Page) => panel(page).getByRole("textbox", { name: "What you do and where you want to grow" });
const question = (page: Page) =>
  panel(page).getByRole("textbox", { name: /^(Describe what you want to find|Next question)$/ });
const log = (page: Page) => panel(page).getByRole("log");
const keyField = (page: Page) => panel(page).getByLabel("Your Gemini API key");
/** The line under the buttons, which a screen reader says when it changes. */
const line = (page: Page) => panel(page).locator("[data-about] [aria-live=polite]");
const stored = (page: Page) => page.evaluate(() => localStorage.getItem("meetup-profile"));
const loaded = (page: Page) => expect(page.getByRole("status")).toHaveText(/ events?$/);
const said = (reply: string): Answer => ({ reply, filters: null, picks: [] });

/** What the request says of the visitor, or `null` when it has no profile. */
function profileOf(body: Sent): string | null {
  const last = body.input.at(-1)!.content.at(-1)!.text;
  return /START OF PROFILE (\S+)\n([\s\S]*?)\nEND OF PROFILE \1/.exec(last)?.[2] ?? null;
}

async function open(page: Page, answers: (Answer | Promise<Answer>)[] = []) {
  await serveEvents(page);
  const sent = await answerGemini(page, answers);
  await page.goto("./");
  await loaded(page);
  return sent;
}

/** The section, with the panel opened first when it is away. */
async function openAbout(page: Page) {
  if ((await panel(page).count()) === 0) await opener(page).click();
  if ((await aboutButton(page).getAttribute("aria-expanded")) !== "true") await aboutButton(page).click();
}

async function remember(page: Page, text = words) {
  await openAbout(page);
  await profile(page).fill(text);
  await inPanel(page, "Save").click();
}

async function ask(page: Page, text: string) {
  if ((await panel(page).count()) === 0) await opener(page).click();
  await question(page).fill(text);
  await question(page).press("Enter");
}

async function saveKey(page: Page) {
  await keyField(page).fill(madeKey);
  await panel(page).getByRole("checkbox", { name: /^I am 18 or older\./ }).check();
  await inPanel(page, "Save the key").click();
}

/** The first question of a visitor, who has no key yet. */
async function askFirst(page: Page, text = "what fits me?") {
  await ask(page, text);
  await saveKey(page);
}

test("the profile goes with the question", async ({ page }) => {
  const sent = await open(page, [said("Seen.")]);
  await opener(page).click();
  await expect(aboutButton(page)).toHaveAttribute("aria-expanded", "false");
  await expect(profile(page)).toHaveCount(0);
  await aboutButton(page).click();
  await expect(aboutButton(page)).toHaveAttribute("aria-expanded", "true");
  await expect(profile(page)).toHaveAttribute("maxlength", "2000");
  await expect(panel(page)).toContainText(kept);
  // The built page stands under a path.
  await expect(panel(page)).toContainText(readByOthers);
  await profile(page).fill(words);
  await inPanel(page, "Save").click();
  expect(await stored(page)).toBe(words);

  await page.reload();
  await loaded(page);
  await askFirst(page);
  await expect(log(page)).toContainText("Seen.");
  expect(profileOf(sent[0]!)).toBe(words);
  await openAbout(page);
  await expect(profile(page)).toHaveValue(words);
  await aboutButton(page).click();
  await expect(profile(page)).toHaveCount(0);
});

test("forget the profile", async ({ page }) => {
  const sent = await open(page, [said("One."), said("Two."), said("Three.")]);
  await remember(page);
  await askFirst(page, "first");
  await expect(log(page)).toContainText("One.");
  expect(profileOf(sent[0]!)).toBe(words);

  await inPanel(page, "Forget").click();
  expect(await stored(page)).toBeNull();
  await expect(profile(page)).toHaveValue("");

  await ask(page, "and then?");
  await expect(log(page)).toContainText("Two.");
  expect(profileOf(sent[1]!)).toBeNull();
  // What was asked and answered stays part of the conversation.
  expect(sent[1]!.input).toHaveLength(3);
  expect(sent[1]!.input[0]!.content.at(-1)!.text).toBe("first");

  await inPanel(page, "New conversation").click();
  await ask(page, "anew");
  await expect(log(page)).toContainText("Three.");
  expect(sent[2]!.input).toHaveLength(1);
  expect(JSON.stringify(sent[2])).not.toContain(words);
});

test("only the saved profile is sent", async ({ page }) => {
  const sent = await open(page, [said("Seen.")]);
  await remember(page);
  await profile(page).fill("Not saved words.");
  await askFirst(page);
  await expect(log(page)).toContainText("Seen.");
  expect(profileOf(sent[0]!)).toBe(words);
  expect(JSON.stringify(sent[0])).not.toContain("Not saved words.");
  await expect(profile(page)).toHaveValue("Not saved words.");
});

test("an unsaved profile survives closing the panel", async ({ page }) => {
  // On a phone "Show in the list" closes the panel.
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, [{ reply: "Filtered.", filters: { text: null, kind: "conference", topics: [], formats: [], countries: [], where: [], from: null, to: null } }]);
  await openAbout(page);
  await profile(page).fill("half of me");
  const there = async () => {
    await opener(page).click();
    await expect(aboutButton(page)).toHaveAttribute("aria-expanded", "true");
    await expect(profile(page)).toHaveValue("half of me");
  };

  await inPanel(page, "Close").click();
  await there();
  await profile(page).press("Escape");
  await expect(panel(page)).toHaveCount(0);
  await there();
  await askFirst(page);
  await expect(log(page)).toContainText("Filtered.");
  await inPanel(page, "Show in the list").click();
  await expect(panel(page)).toHaveCount(0);
  await there();
  // Also through closing the section alone.
  await aboutButton(page).click();
  await aboutButton(page).click();
  await expect(profile(page)).toHaveValue("half of me");
  expect(await stored(page)).toBeNull();
});

test("a late refusal leaves the profile that is being typed", async ({ page }) => {
  const refusal = held();
  await open(page, [refusal.answer]);
  await askFirst(page);
  await openAbout(page);
  await profile(page).fill("half of me");
  refusal.release({ status: 401 });
  await expect(keyField(page)).toBeVisible();
  await expect(profile(page)).toBeFocused();
  await expect(profile(page)).toHaveValue("half of me");
});

test("about you by keyboard on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const sent = await open(page);
  await opener(page).click();
  const inside = () => panel(page).evaluate((element) => element.contains(document.activeElement));
  const round = async () => {
    const reached = new Set<string>();
    for (const key of ["Tab", "Shift+Tab"]) {
      for (let i = 0; i < 16; i++) {
        await page.keyboard.press(key);
        expect(await inside()).toBe(true);
        reached.add(
          await page.evaluate(() => {
            const at = document.activeElement!;
            return `${at.closest("[data-about]") ? "about: " : ""}${at.tagName} ${at.textContent}`;
          }),
        );
      }
    }
    return [...reached];
  };

  expect(await round()).toContain("BUTTON About you");
  await aboutButton(page).click();
  const all = await round();
  for (const one of ["BUTTON About you", "about: BUTTON Save", "about: BUTTON Forget"]) expect(all).toContain(one);
  expect(all.filter((one) => one.startsWith("about: TEXTAREA"))).toHaveLength(1);

  await profile(page).fill("one");
  await profile(page).press("Enter");
  await profile(page).pressSequentially("two");
  await expect(profile(page)).toHaveValue("one\ntwo");
  await expect(log(page)).toBeEmpty();
  await expect(question(page)).toHaveValue("");
  expect(await stored(page)).toBeNull();
  expect(sent).toHaveLength(0);
});

test("save and forget keep the focus", async ({ page }) => {
  await open(page);
  await openAbout(page);
  await profile(page).fill(words);
  for (const name of ["Save", "Forget"]) {
    const button = inPanel(page, name);
    await button.focus();
    await page.keyboard.press("Enter");
    await expect(button).toBeFocused();
    await button.click();
    await expect(button).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(panel(page)).toHaveCount(0);
    await opener(page).click();
  }
});

test("a profile forgotten in another tab is not sent", async ({ page, context }) => {
  await open(page);
  await remember(page);
  const other = await context.newPage();
  const sent = await open(other, [said("Seen."), said("Again.")]);
  await askFirst(other);
  await expect(log(other)).toContainText("Seen.");
  expect(profileOf(sent[0]!)).toBe(words);
  await openAbout(other);
  await expect(profile(other)).toHaveValue(words);

  await inPanel(page, "Forget").click();
  await expect(profile(other)).toHaveValue("");
  await ask(other, "and now?");
  await expect(log(other)).toContainText("Again.");
  expect(profileOf(sent[1]!)).toBeNull();
});

test("a profile without a key goes nowhere", async ({ page }) => {
  const hosts: string[] = [];
  page.on("request", (request) => hosts.push(new URL(request.url()).hostname));
  const sent = await open(page, [said("Seen.")]);
  await ask(page, "waiting question");
  await remember(page);
  await page.waitForTimeout(300);
  expect(hosts).not.toContain("generativelanguage.googleapis.com");
  expect(sent).toHaveLength(0);

  await saveKey(page);
  await expect(log(page)).toContainText("Seen.");
  expect(sent).toHaveLength(1);
  expect(profileOf(sent[0]!)).toBe(words);
});

test("the profile outlives the conversation and the key", async ({ page }) => {
  const sent = await open(page, [said("One."), said("Two."), { status: 500 }, said("Again.")]);
  await remember(page);
  await askFirst(page, "first");
  await expect(log(page)).toContainText("One.");

  await inPanel(page, "New conversation").click();
  await ask(page, "second");
  await expect(log(page)).toContainText("Two.");
  expect(profileOf(sent[1]!)).toBe(words);

  await inPanel(page, "Remove the key").click();
  await expect(profile(page)).toHaveValue(words);
  expect(await stored(page)).toBe(words);
  await saveKey(page);
  await ask(page, "third");
  await expect(log(page)).toContainText("Google could not answer.");
  expect(profileOf(sent[2]!)).toBe(words);

  await remember(page, "Now I lead a team.");
  await inPanel(page, "Ask again").click();
  await expect(log(page)).toContainText("Again.");
  expect(profileOf(sent[3]!)).toBe("Now I lead a team.");
});

test("the line says what is not saved and what a press did", async ({ page }) => {
  await open(page);
  await openAbout(page);
  const holds = `${kept} ${readByOthers}`;
  const edited = `${notSaved} ${readByOthers}`;
  await expect(line(page)).toHaveText(holds);
  await profile(page).fill(words);
  await expect(line(page)).toHaveText(edited);
  await inPanel(page, "Save").click();
  await expect(line(page)).toHaveText(holds);

  // An edit, and the saved text typed back.
  await profile(page).fill("Other words.");
  await expect(line(page)).toHaveText(edited);
  await profile(page).fill(words);
  await expect(line(page)).toHaveText(holds);
  // An emptied field over a saved profile is an edit too.
  await profile(page).fill("");
  await expect(line(page)).toHaveText(edited);
  await profile(page).fill(words);

  // Said also when nothing was edited, so that the line changes.
  await inPanel(page, "Forget").click();
  await expect(line(page)).toHaveText(forgotten);
  await profile(page).fill("x");
  await expect(line(page)).toHaveText(edited);
  await profile(page).fill("");
  await expect(line(page)).toHaveText(holds);

  // To save an emptied field forgets too.
  await remember(page);
  await profile(page).fill("  ");
  await inPanel(page, "Save").click();
  await expect(line(page)).toHaveText(forgotten);
});

test("an old profile that may stay is said", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("meetup-profile", "Old words.");
    for (const method of ["setItem", "removeItem"] as const) {
      Storage.prototype[method] = () => {
        throw new DOMException("full", "QuotaExceededError");
      };
    }
  });
  await open(page);
  await remember(page);
  await expect(line(page)).toHaveText(`${notKept} It is sent to Google with each question. ${oldMayStay} ${readByOthers}`);
  await expect(profile(page)).toHaveValue(words);
});

test("a forgotten profile may stand in earlier answers", async ({ page }) => {
  const quoting = `As you said, “${words}”, look at security days.`;
  const sent = await open(page, [said(quoting), said("Two."), said("Three.")]);
  await remember(page);
  await askFirst(page, "first");
  await expect(log(page)).toContainText(quoting);

  await inPanel(page, "Forget").click();
  await expect(line(page)).toHaveText(`${forgotten} ${mayRepeatAlone}`);

  // The answer that repeats it still goes with a follow-up, as part of the conversation.
  await ask(page, "and then?");
  await expect(log(page)).toContainText("Two.");
  expect(profileOf(sent[1]!)).toBeNull();
  expect(sent[1]!.input[1]!.content[0]!.text).toContain(words);
  await expect(line(page)).toHaveText(`${forgotten} ${mayRepeatAlone}`);

  // A new conversation has no such answer, and nothing of it is sent. The one before it still has.
  await inPanel(page, "New conversation").click();
  await expect(line(page)).toHaveText(`${forgotten} ${mayRepeat}`);
  await ask(page, "anew");
  await expect(log(page)).toContainText("Three.");
  expect(JSON.stringify(sent[2])).not.toContain(words);
  await panel(page).getByRole("tab", { name: /^first/ }).click();
  await inPanel(page, "Close conversation: first").click();
  // Any answer counts, also one that came after: the panel does not tell them apart.
  await expect(line(page)).toHaveText(`${forgotten} ${mayRepeatAlone}`);
});

test("the header says that a profile is saved", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  await opener(page).click();
  await expect(aboutButton(page)).toHaveText("About you");
  await aboutButton(page).click();
  await profile(page).fill(words);
  // Only what is saved.
  await expect(aboutButton(page)).toHaveText("About you");
  await inPanel(page, "Save").click();
  await expect(aboutButton(page)).toHaveText("About you · saved");

  // Also one that was stored before the page was opened, with the section closed.
  await page.reload();
  await loaded(page);
  await opener(page).click();
  await expect(aboutButton(page)).toHaveText("About you · saved");
  await expect(aboutButton(page)).toHaveAttribute("aria-expanded", "false");
  // It stands in one line beside the heading and "Close", also on the narrowest phone.
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    const heading = (await panel(page).getByRole("heading", { name: "Ask AI" }).boundingBox())!;
    const about = (await aboutButton(page).boundingBox())!;
    const close = (await inPanel(page, "Close").boundingBox())!;
    expect(heading.height).toBeLessThan(32);
    expect(about.height).toBe(close.height);
    expect(about.x).toBeGreaterThanOrEqual(heading.x + heading.width);
    expect(close.x).toBeGreaterThanOrEqual(about.x + about.width);
    expect(close.x + close.width).toBeLessThanOrEqual(width);
  }

  await aboutButton(page).click();
  await inPanel(page, "Forget").click();
  await expect(aboutButton(page)).toHaveText("About you");
});

test("a browser that will not keep the profile says so", async ({ page }) => {
  await page.addInitScript(() => {
    for (const method of ["setItem", "removeItem"] as const) {
      const real = Storage.prototype[method] as (this: Storage, ...args: string[]) => void;
      Storage.prototype[method] = function (this: Storage, ...args: string[]) {
        if (args[0] === "meetup-profile") throw new DOMException("full", "QuotaExceededError");
        real.apply(this, args);
      };
    }
  });
  const sent = await open(page, [said("Seen.")]);
  await remember(page);
  await expect(panel(page)).toContainText(notKept);
  await expect(panel(page)).not.toContainText("Kept in this browser");
  await expect(panel(page)).not.toContainText(readByOthers);
  // What goes to Google is said also then.
  await expect(panel(page)).toContainText("sent to Google with each question");
  await askFirst(page);
  await expect(log(page)).toContainText("Seen.");
  expect(profileOf(sent[0]!)).toBe(words);

  await inPanel(page, "Forget").click();
  await expect(panel(page)).toContainText(mayStay);
  await expect(panel(page)).not.toContainText(notKept);
  await expect(profile(page)).toHaveValue("");
});

test("the privacy page names the profile", async ({ page }) => {
  await page.goto("./privacy/");
  const text = page.getByRole("main");
  await expect(text.getByRole("listitem").filter({ hasText: "“About you”" })).toHaveCount(1);
  await expect(text).toContainText("What you save under “About you” is kept in this browser, on your device");
  // Each is checked, whatever the others give.
  await expect.soft(text).toContainText(mayRepeat);
  await expect.soft(text).toContainText("other sites of the same owner can read and change what your browser keeps here");
  await expect
    .soft(text)
    .toContainText("Do not put into a question, or under “About you”, what you would not want others to read.");
});

for (const { width, height, withKey } of [
  { width: 1280, height: 800, withKey: false },
  { width: 844, height: 390, withKey: true },
]) {
  test(`about you takes no room from the conversation at ${width} x ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page, [said("Here.")]);
    await opener(page).click();
    if (withKey) {
      await askFirst(page);
      await expect(log(page)).toContainText("Here.");
    }
    const holds = async () => {
      // The part that scrolls the conversation, and the form of the key.
      expect((await log(page).locator("..").boundingBox())!.height).toBeGreaterThanOrEqual(128);
      if (!withKey) await expect(inPanel(page, "Save the key")).toBeInViewport({ ratio: 1 });
    };

    // How far the conversation is scrolled.
    const scrolled = () => log(page).locator("..").evaluate((element) => element.scrollTop);
    await holds();
    const before = await scrolled();
    await aboutButton(page).click();
    await holds();
    // Closed again, the conversation stands where it was.
    await aboutButton(page).click();
    expect(await scrolled()).toBe(before);
    await aboutButton(page).click();
    await holds();
    for (const part of [profile(page), inPanel(page, "Save"), inPanel(page, "Forget"), panel(page).getByText(readByOthers)]) {
      await part.scrollIntoViewIfNeeded();
      await expect(part).toBeInViewport({ ratio: 1 });
    }
    if (!withKey) {
      // Where the visitor has scrolled to meanwhile is not taken back. The long words of the form are
      // opened, or it is too short to stand scrolled with the section closed.
      await panel(page).getByText("More", { exact: true }).click();
      await log(page)
        .locator("..")
        .evaluate(
          (element) =>
            new Promise((drawn) => {
              element.scrollTop = 30;
              requestAnimationFrame(() => requestAnimationFrame(drawn));
            }),
        );
      await aboutButton(page).click();
      expect(await scrolled()).toBe(30);
      await panel(page).getByText("More", { exact: true }).click();

      // The first question, with the section open.
      await aboutButton(page).click();
      await ask(page, "what fits me?");
      await expect(log(page)).toContainText("It is sent when your key is saved.");
      await holds();

      // The first question, and the section opened after it.
      await page.reload();
      await loaded(page);
      await ask(page, "what fits me?");
      await expect(log(page)).toContainText("It is sent when your key is saved.");
      await aboutButton(page).click();
      await holds();
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
  });
}
