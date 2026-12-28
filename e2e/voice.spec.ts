// A question by voice. The microphone is made by the browser, and Google is answered by the test.
import { expect, test, type Page } from "@playwright/test";
import { serveEvents } from "./support/events";
import { answerGemini, held, type Answer, type Sent } from "./support/gemini";

test.use({
  launchOptions: { args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] },
});

const panel = (page: Page) => page.locator("aside[data-chat]");
const button = (page: Page, name: string) => panel(page).getByRole("button", { name, exact: true });
const mic = (page: Page) => button(page, "Ask by voice");
const log = (page: Page) => panel(page).getByRole("log");
const asked = (page: Page) => log(page).locator("p", { hasText: /You asked:|Google heard:/ });
const field = (page: Page) =>
  panel(page).getByRole("textbox", { name: /^(Describe what you want to find|Next question)$/ });

const answer = (reply: string, heard?: string): Answer => ({ reply, heard, filters: null, picks: [] });
const parts = (body: Sent) => body.input.flatMap((step) => step.content);
const audioOf = (body: Sent) => parts(body).filter((part) => part.type === "audio");

async function open(page: Page, answers: (Answer | Promise<Answer>)[] = []) {
  await serveEvents(page);
  const sent = await answerGemini(page, answers);
  await page.goto("./");
  await expect(page.getByRole("status")).toHaveText(/ events?$/);
  await page.getByRole("button", { name: "Ask AI", exact: true }).click();
  return sent;
}

async function saveKey(page: Page) {
  await panel(page).getByLabel("Your Gemini API key").fill("made-up-key-for-tests-0001");
  await panel(page).getByRole("checkbox", { name: /^I am 18 or older\./ }).check();
  await button(page, "Save the key").click();
}

async function record(page: Page) {
  await mic(page).click();
  // Long enough for the made microphone to give something.
  await expect(panel(page).locator("[data-recording]")).toContainText("1 s");
}

async function speak(page: Page) {
  await record(page);
  await button(page, "Stop and send").click();
}

/** Counts what asks for the microphone, and which tracks were let go. */
const watchMicrophone = (page: Page) =>
  page.addInitScript(() => {
    const real = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    const streams: MediaStream[] = [];
    Object.assign(window, { streams });
    navigator.mediaDevices.getUserMedia = async (constraints) => {
      const stream = await real(constraints);
      streams.push(stream);
      return stream;
    };
  });
const microphone = (page: Page) =>
  page.evaluate(() => {
    const { streams } = window as unknown as { streams: MediaStream[] };
    return { asked: streams.length, live: streams.flatMap((s) => s.getTracks()).filter((t) => t.readyState === "live").length };
  });

test("ask by voice", async ({ page }) => {
  await watchMicrophone(page);
  const late = held();
  const sent = await open(page, [late.answer]);
  await saveKey(page);
  await speak(page);

  await expect(asked(page)).toHaveText("You asked: Voice message");
  late.release(answer("Here you are.", "which meetups are in May"));
  await expect(asked(page)).toHaveText("Google heard: which meetups are in May");
  await expect(log(page)).toContainText("Here you are.");

  expect(sent).toHaveLength(1);
  const [audio, ...more] = audioOf(sent[0]!);
  expect(more).toHaveLength(0);
  expect(audio!.mime_type).toBe("audio/webm");
  expect(audio!.data!.length).toBeGreaterThan(100);
  expect(await microphone(page)).toEqual({ asked: 1, live: 0 });
});

test("history holds words", async ({ page }) => {
  const sent = await open(page, [answer("One.", "rust in Belgrade"), answer("Two."), answer("Three.")]);
  await saveKey(page);
  await speak(page);
  await expect(log(page)).toContainText("One.");

  await speak(page);
  await expect(log(page)).toContainText("Two.");
  await expect(asked(page).last()).toHaveText("You asked: Voice message (words not returned)");

  await field(page).fill("and in June?");
  await field(page).press("Enter");
  await expect(log(page)).toContainText("Three.");

  expect(audioOf(sent[2]!)).toHaveLength(0);
  const texts = parts(sent[2]!).map((part) => part.text);
  expect(texts).toContainEqual(expect.stringMatching(/\nSTART OF TRANSCRIPT \S+\nrust in Belgrade\nEND OF TRANSCRIPT \S+$/));
  expect(texts).toContain("Voice message (words not returned)");
});

test("a spoken question with no answer can be asked again", async ({ page }) => {
  const sent = await open(page, [{ status: 500 }, answer("Now.", "what is on")]);
  await saveKey(page);
  await speak(page);
  await button(page, "Ask again").click();
  await expect(asked(page)).toHaveText("Google heard: what is on");
  expect(audioOf(sent[1]!)).toEqual(audioOf(sent[0]!));
});

test("a recording stops at 60 s and waits for a press", async ({ page }) => {
  await watchMicrophone(page);
  await page.clock.install();
  const sent = await open(page, [answer("Heard.", "a long question")]);
  await saveKey(page);
  await record(page);
  const bar = panel(page).locator("[data-recording]");
  await expect(bar).toContainText("of 60 s");
  await page.clock.runFor(61_000);
  await expect(bar).toContainText("Stopped at 60 s");
  await expect.poll(() => microphone(page)).toEqual({ asked: 1, live: 0 });
  expect(sent).toHaveLength(0);
  await button(page, "Send").click();
  await expect(asked(page)).toHaveText("Google heard: a long question");
  expect(audioOf(sent[0]!)[0]!.data!.length).toBeGreaterThan(100);

  await record(page);
  await page.clock.runFor(61_000);
  await button(page, "Cancel").click();
  await expect(mic(page)).toBeVisible();
  expect(sent).toHaveLength(1);
});

test("no recording, nothing sent", async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException("no", "NotAllowedError"));
  });
  const sent = await open(page);
  await saveKey(page);
  await mic(page).click();
  await expect(panel(page).getByRole("alert")).toHaveText(
    "The browser did not allow the microphone. Allow it for this site to ask by voice.",
  );
  await expect(mic(page)).toBeVisible();
  await expect(asked(page)).toHaveCount(0);
  expect(sent).toHaveLength(0);
});

test("a cancelled recording is not sent", async ({ page }) => {
  await watchMicrophone(page);
  const sent = await open(page);
  await saveKey(page);
  await record(page);
  await expect(button(page, "Stop and send")).toBeFocused();
  await button(page, "Cancel").click();
  await expect(mic(page)).toBeVisible();
  await expect.poll(() => microphone(page)).toEqual({ asked: 1, live: 0 });

  // Closing the panel ends a recording too.
  await record(page);
  await page.keyboard.press("Escape");
  await expect(panel(page)).toHaveCount(0);
  await expect.poll(() => microphone(page)).toEqual({ asked: 2, live: 0 });
  await expect(page.getByRole("button", { name: "Ask AI", exact: true })).toBeVisible();
  expect(sent).toHaveLength(0);
});

test("without a key no recording starts", async ({ page }) => {
  await watchMicrophone(page);
  await open(page);
  await mic(page).click();
  await expect(panel(page).getByRole("alert")).toHaveText("Save your key first, then press the microphone again.");
  await expect(panel(page).locator("[data-recording]")).toHaveCount(0);
  expect(await microphone(page)).toEqual({ asked: 0, live: 0 });
  await saveKey(page);
  await expect(panel(page).getByRole("alert")).toHaveCount(0);
});

for (const [what, script] of [
  ["MediaRecorder", () => Reflect.deleteProperty(window, "MediaRecorder")],
  ["a microphone", () => void (navigator.mediaDevices.enumerateDevices = () => Promise.resolve([]))],
] as const) {
  test(`a browser without ${what} shows no button`, async ({ page }) => {
    await page.addInitScript(script);
    await open(page);
    await expect(button(page, "Send")).toBeVisible();
    await expect(mic(page)).toHaveCount(0);
  });
}

const refusedWords = "The recording was not sent, because Google refused your key. Save a key, then record again.";
const gone = async (page: Page) => {
  await expect(panel(page).locator("[data-recording]")).toHaveCount(0);
  await expect.poll(async () => (await microphone(page)).live).toBe(0);
};

test("a key refused in another conversation says why the recording is not sent", async ({ page }) => {
  await watchMicrophone(page);
  const refusal = held();
  const sent = await open(page, [refusal.answer]);
  await saveKey(page);
  await field(page).fill("first");
  await field(page).press("Enter");
  await button(page, "New conversation").click();
  await record(page);
  refusal.release({ status: 401 });
  await expect(panel(page).getByRole("alert")).toHaveText(refusedWords);
  await gone(page);
  expect(sent).toHaveLength(1);
});

test("no other question can be pressed while one is spoken", async ({ page }) => {
  const sent = await open(page, [{ status: 500 }, answer("Now.", "spoken")]);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: /^Ask AI about / }).first().click();
  await saveKey(page);
  await panel(page).getByRole("textbox").fill("typed");
  await panel(page).getByRole("textbox").press("Enter");
  await expect(button(page, "Ask again")).toBeVisible();
  await record(page);
  for (const name of ["Who is it for?", "Ask again"]) {
    await expect(button(page, name)).toHaveAttribute("aria-disabled", "true");
    await button(page, name).dispatchEvent("click");
  }
  await button(page, "Stop and send").click();
  await expect(log(page)).toContainText("Now.");
  expect(sent).toHaveLength(2);
  expect(audioOf(sent[1]!)).toHaveLength(1);
});

test("the ready questions wait while the browser asks for the microphone", async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () => new Promise<MediaStream>(() => {});
  });
  const sent = await open(page);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: /^Ask AI about / }).first().click();
  await saveKey(page);
  await mic(page).click();
  await expect(button(page, "Who is it for?")).toHaveAttribute("aria-disabled", "true");
  await button(page, "Who is it for?").dispatchEvent("click");
  expect(sent).toHaveLength(0);
});

test("another conversation drops a recording", async ({ page }) => {
  await watchMicrophone(page);
  const sent = await open(page, [answer("One.")]);
  await saveKey(page);
  await field(page).fill("first");
  await field(page).press("Enter");
  await expect(log(page)).toContainText("One.");

  await record(page);
  await button(page, "New conversation").click();
  await gone(page);
  await record(page);
  await panel(page).getByRole("tab", { name: /^first/ }).click();
  await gone(page);
  await record(page);
  // Closing another conversation leaves the recording of the shown one.
  await button(page, "Close conversation: Conversation 2").click();
  await expect(panel(page).getByRole("tablist")).toHaveCount(0);
  await expect(button(page, "Stop and send")).toBeVisible();
  await button(page, "Cancel").click();
  await gone(page);
  await button(page, "New conversation").click();
  await panel(page).getByRole("tab", { name: /^first/ }).click();
  await record(page);
  await button(page, "Close conversation: first").click();
  await gone(page);
  await expect(panel(page).getByRole("alert")).toHaveCount(0);
  expect(await microphone(page)).toEqual({ asked: 4, live: 0 });
  expect(sent).toHaveLength(1);
});

/** Holds the reading of a recording until the test lets it go. */
const slowReading = (page: Page) =>
  page.addInitScript(() => {
    const real = Blob.prototype.arrayBuffer;
    const waiting: (() => void)[] = [];
    Object.assign(window, { waiting });
    Blob.prototype.arrayBuffer = async function () {
      await new Promise<void>((done) => waiting.push(done));
      return real.call(this);
    };
  });
const readOn = (page: Page) =>
  page.evaluate(async () => {
    const { waiting } = window as unknown as { waiting: (() => void)[] };
    waiting.splice(0).forEach((done) => done());
    await new Promise((done) => setTimeout(done, 200));
  });
const reading = (page: Page) =>
  expect.poll(() => page.evaluate(() => (window as unknown as { waiting: unknown[] }).waiting.length)).toBe(1);

test("a recording that is being sent can still be dropped", async ({ page }) => {
  await slowReading(page);
  const sent = await open(page, [answer("One."), answer("Spoken.", "said")]);
  await saveKey(page);
  await field(page).fill("first");
  await field(page).press("Enter");
  await expect(log(page)).toContainText("One.");

  // Another conversation, then "Cancel", then the panel closed.
  for (const drop of [
    () => button(page, "New conversation").click(),
    () => button(page, "Cancel").click(),
    () => page.keyboard.press("Escape"),
  ]) {
    await speak(page);
    await reading(page);
    await drop();
    await readOn(page);
    expect(sent).toHaveLength(1);
  }

  await page.getByRole("button", { name: "Ask AI", exact: true }).click();
  await speak(page);
  await reading(page);
  await readOn(page);
  await expect(log(page)).toContainText("Spoken.");
  expect(sent).toHaveLength(2);
});
