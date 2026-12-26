import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { newEvent } from "../src/lib/events/new-event";
import type { MergedEvent } from "../src/lib/events/types";
import { sources } from "../src/lib/sources/catalog";
import { detailsOrNone } from "./details";
import type { PublicGet } from "./public-get";
import { readKept, readPages, writeEvents, writeKept, writePages } from "./write-events";

let folder: string;
beforeEach(async () => {
  folder = await mkdtemp(path.join(os.tmpdir(), "events-"));
});
afterEach(() => rm(folder, { recursive: true, force: true }));

const event = (id: string) => ({ id }) as MergedEvent;
const made = newEvent({
  key: "a",
  sourceId: "owasp",
  kind: "meetup",
  title: "A talk",
  startsAt: "2027-01-10",
  url: "https://example.com/a",
});
if (!made.ok) throw new Error(made.problems.join());
const listed = made.event;
const read = async (name: string) => JSON.parse(await readFile(path.join(folder, "data", name), "utf8"));

test("writes what is to come and what is over, with the time of the reading", async () => {
  const data = path.join(folder, "data");
  const now = new Date("2026-12-25T09:00:00Z");
  const details = { b: { description: "About it" } };
  await writeEvents(data, { upcoming: [event("a")], past: [], details: {} }, now);
  await writeEvents(data, { upcoming: [event("b")], past: [event("c")], details }, now);
  const head = { readAt: "2026-12-25T09:00:00.000Z", sources };
  expect(await read("events.json")).toEqual({ ...head, events: [event("b")] });
  // The licences ask that the sources are named, also to those who take the file.
  expect(await read("past.json")).toEqual({ ...head, events: [event("c")] });
  expect(await read("details.json")).toEqual({ readAt: head.readAt, events: details });
  expect((await readdir(data)).sort()).toEqual(["details.json", "events.json", "past.json"]);
});

test("publishes the events when the details fail", async () => {
  const data = path.join(folder, "data");
  const now = new Date("2026-12-25T09:00:00Z");
  // The reading throws.
  const broken = {
    get url(): string {
      throw new Error("broken\n::add-mask::x", { cause: "what another side sent" });
    },
  } as MergedEvent;
  const get: PublicGet = async () => {
    throw new Error("not asked");
  };
  const { details, problems } = await detailsOrNone([broken], path.join(folder, "pages.json"), get, []);
  expect(problems).toEqual([`details: none, because "broken ::add-mask::x"`]);
  await writeEvents(data, { upcoming: [event("a")], past: [], details }, now);
  expect(await read("events.json")).toMatchObject({ events: [event("a")] });
  expect(await read("details.json")).toEqual({ readAt: "2026-12-25T09:00:00.000Z", events: {} });
});

test("what was read of the pages is kept at once", async () => {
  const file = path.join(folder, "cache", "pages.json");
  const listed_ = [{ ...listed, alsoIn: [] }];
  const get: PublicGet = async (url) => ({
    url,
    type: "text/html",
    body: Buffer.from('<meta name="description" content="About it">'),
  });
  expect(await readPages(file)).toEqual({});
  const { details } = await detailsOrNone(listed_, file, get, []);
  expect(details).toEqual({ [listed.id]: { description: "About it" } });
  expect(Object.keys(await readPages(file))).toEqual([listed.url]);
  // One that is over had the address, so what the page says may be of that one.
  const over = { ...listed_[0]!, id: "owasp-000000000000", title: "Another talk", startsAt: "2026-01-10" };
  expect((await detailsOrNone(listed_, file, get, [over])).details).toEqual({});
});

test.each(["{", "[1]", "null", "1"])("a broken file of pages means none: %s", async (text) => {
  const file = path.join(folder, "pages.json");
  await writeFile(file, text);
  expect(await readPages(file)).toEqual({});
  await writePages(file, {});
  expect(await readFile(file, "utf8")).toBe("{}");
});

test("what is kept is read again, and no file means nothing", async () => {
  const file = path.join(folder, "cache", "readings.json");
  expect(await readKept(file)).toEqual({ kept: {}, problem: null });
  await writeKept(file, { owasp: [listed] });
  expect(await readKept(file)).toEqual({ kept: { owasp: [listed] }, problem: null });
});

test("what is kept is checked again, as it may have been changed", async () => {
  const file = path.join(folder, "readings.json");
  const wrong = [
    { ...listed, url: "javascript:alert(1)" },
    { ...listed, sourceId: "confs-tech" },
    { ...listed, id: "<b>" },
    { ...listed, extra: 1 },
    null,
  ];
  await writeFile(file, JSON.stringify({ owasp: [{ ...listed, title: "A\u200b  talk" }, ...wrong], other: [listed] }));
  expect(await readKept(file)).toEqual({
    kept: { owasp: [{ ...listed, title: "A talk" }] },
    problem: "5 kept events are wrong and left out",
  });
});

test.each(["{", "[1]", "null"])("a broken file means nothing, and is named: %s", async (text) => {
  const file = path.join(folder, "readings.json");
  await writeFile(file, text);
  expect(await readKept(file)).toEqual({ kept: {}, problem: "what was kept cannot be read" });
});
