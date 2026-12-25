import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test, vi } from "vitest";
import { newEvent } from "../src/lib/events/new-event";
import type { ListedEvent } from "../src/lib/events/types";
import type { Get } from "./get";
import { directLinks, readLinks, type Links } from "./links";

function event(name: string, url = `https://dev.events/conferences/${name}`): ListedEvent {
  const made = newEvent({ key: url, sourceId: "dev-events", kind: "meetup", title: name, startsAt: "2027-01-06", url, provider: "dev.events" });
  if (!made.ok) throw new Error(made.problems.join());
  return made.event;
}

const many = (count: number) => Array.from({ length: count }, (_, i) => event(`e${i}`));

/** As dev.events writes it when it cannot show the other site in a frame. */
const page = (href: string) =>
  `<a href="/">dev.events</a> <p>preview is not available. <a class="has-text-grey-light"\n        href="${href}" target="_blank" rel="nofollow noopener noreferrer">Visit</a> website.</p>`;

const framed = '<iframe src="https://principal.dev"></iframe>';
const answers = (html: string) => vi.fn(async () => Buffer.from(html));
const fails = () =>
  vi.fn(async (): Promise<Buffer> => {
    throw new Error("HTTP 429 of dev.events");
  });
const meetup = "https://www.meetup.com/code-mavens/events/317894175/";
const day = 86_400_000;
const at = Date.UTC(2026, 11, 25);
const run = (events: ListedEvent[], links: Links, get: Get, time = at) =>
  directLinks(events, links, get, () => time);

test("an event links straight to the page that holds it", async () => {
  const listed = event("nix-317894175");
  const get = answers(page(meetup));
  const { events } = await run([listed], {}, get);
  expect(events).toEqual([{ ...listed, url: meetup, provider: "Meetup" }]);
  expect(get.mock.calls).toEqual([["https://dev.events/conferences/nix-317894175"]]);
});

test("the address is read as HTML writes it", async () => {
  const { events } = await run([event("a")], {}, answers(page("https://voxel51.com/events/a?x=1&amp;y=2")));
  expect(events[0]).toMatchObject({ url: "https://voxel51.com/events/a?x=1&y=2", provider: null });
});

test("a page is read once, and its address is remembered", async () => {
  const listed = event("nix-317894175");
  const first = await run([listed], {}, answers(page(meetup)));
  const get = answers("");
  const second = await run([listed], first.links, get, at + 100 * day);
  expect(second.events).toEqual(first.events);
  expect(get).not.toHaveBeenCalled();
});

test("a page without an address, or that cannot be read, is asked for again only after a week", async () => {
  const listed = [event("framed"), event("gone")];
  const get = vi.fn(async (url: string) => {
    if (url.endsWith("gone")) throw new Error("HTTP 404 of dev.events");
    return Buffer.from(framed);
  });
  const first = await directLinks(listed, {}, get, () => at);
  expect(first.events).toEqual(listed);
  expect(first.problems).toEqual(["dev-events: 1 event pages cannot be read"]);

  get.mockClear();
  const soon = await directLinks(listed, first.links, get, () => at + 6 * day);
  expect(get).not.toHaveBeenCalled();
  await directLinks(listed, soon.links, get, () => at + 8 * day);
  expect(get).toHaveBeenCalledTimes(2);
});

test("only an https address of an allowed site is taken", async () => {
  for (const href of [
    "javascript:alert(1)",
    "http://www.meetup.com/a/events/1/",
    "https://evil.example/",
    "https://www.meetup.com.evil.example/",
    "https://evilmeetup.com/",
    "https://user@www.meetup.com/",
    "https://www.meetup.com:8443/",
    `https://www.meetup.com/${"a".repeat(600)}`,
    // Short until it is written as an address.
    `https://www.meetup.com/${"é".repeat(200)}`,
    "/conferences/another",
  ]) {
    const listed = event("a");
    const { events } = await run([listed], {}, answers(page(href)));
    expect(events, href).toEqual([listed]);
    // Nor from what was remembered, which could have been changed.
    const kept = await run([listed], { [listed.id]: { url: href, at } }, answers(""));
    expect(kept.events, href).toEqual([listed]);
  }
});

test("only the event pages of dev.events are asked for", async () => {
  const get = answers(page(meetup));
  const odd = ["https://example.com/conferences/a", "http://dev.events/conferences/b", "https://dev.events/meetups/c", "https://dev.events.evil.example/conferences/d"];
  const listed = odd.map((url, i) => event(`e${i}`, url));
  expect((await run(listed, {}, get)).events).toEqual(listed);
  expect(get).not.toHaveBeenCalled();
});

test("after many pages in a row that cannot be read no more are asked for, and the next run goes on", async () => {
  const listed = many(30);
  const get = fails();
  const first = await run(listed, {}, get);
  expect(first.events).toEqual(listed);
  expect(get).toHaveBeenCalledTimes(20);
  expect(first.problems).toEqual(["dev-events: 20 event pages cannot be read, so no more were asked for"]);
  get.mockClear();
  await run(listed, first.links, get, at + day);
  expect(get).toHaveBeenCalledTimes(10);
});

test("one run asks for a limited number of pages", async () => {
  const get = answers(page(meetup));
  const { problems } = await run(many(700), {}, get);
  expect(get).toHaveBeenCalledTimes(600);
  expect(problems).toEqual(["dev-events: 100 event pages wait for the next run"]);
});

test("no page is asked for after ten minutes", async () => {
  let time = at;
  const get = vi.fn(async () => {
    time += 60_000;
    return Buffer.from(page(meetup));
  });
  const { problems } = await directLinks(many(25), {}, get, () => time);
  expect(get).toHaveBeenCalledTimes(10);
  expect(problems).toEqual(["dev-events: 15 event pages wait for the next run"]);
});

test("pages that give no address at all are told of, and not remembered", async () => {
  // Such as when dev.events changes its pages.
  const listed = many(25);
  const get = answers(page(meetup).replace(">Visit<", ">Open<"));
  const first = await run(listed, {}, get);
  expect(first.problems).toEqual(["dev-events: none of 25 event pages gave an address"]);
  get.mockClear();
  await run(listed, first.links, get, at + day);
  expect(get).toHaveBeenCalledTimes(25);
});

test("pages that are read again and still give nothing are no sign of changed pages", async () => {
  const listed = [event("found"), ...many(25)];
  const get = vi.fn(async (url: string) => Buffer.from(url.endsWith("found") ? page(meetup) : framed));
  const first = await directLinks(listed, {}, get, () => at);
  const later = await directLinks(listed, first.links, get, () => at + 8 * day);
  expect(later.problems).toEqual([]);
  get.mockClear();
  await directLinks(listed, later.links, get, () => at + 9 * day);
  expect(get).not.toHaveBeenCalled();
});

test("the month counts from the last time the event was listed", async () => {
  const listed = event("a");
  const first = await run([listed], {}, answers(page(meetup)));
  const later = await run([listed], first.links, answers(""), at + 100 * day);
  // Missing from one list, such as when the page of its country cannot be read.
  const missed = await run([], later.links, answers(""), at + 101 * day);
  expect(missed.links).toEqual({ [listed.id]: { url: meetup, at: at + 100 * day } });
});

test("what is remembered of events that are no longer listed is dropped after a month", async () => {
  const links: Links = { "dev-events-000000000001": { url: meetup, at } };
  expect((await run([], links, answers(""), at + 29 * day)).links).toEqual(links);
  expect((await run([], links, answers(""), at + 31 * day)).links).toEqual({});
});

test("what is remembered from a time still to come is left out", async () => {
  const listed = event("a");
  const get = answers(page(meetup));
  const { events } = await run([listed], { [listed.id]: { url: null, at: at + 365 * day } }, get);
  expect(events[0]).toMatchObject({ url: meetup });
  expect((await run([], { other: { url: meetup, at: at + day } }, answers(""))).links).toEqual({});
});

test("a remembered file that is missing, broken or odd is left out", async () => {
  const folder = await mkdtemp(path.join(tmpdir(), "links-"));
  const file = path.join(folder, "links.json");
  expect(await readLinks(file)).toEqual({});
  for (const content of ["{", "null", "[1]", '"text"']) {
    await writeFile(file, content);
    expect(await readLinks(file), content).toEqual({});
  }
  await writeFile(file, JSON.stringify({ good: { url: meetup, at }, none: { url: null, at }, number: { url: 7, at }, undated: { url: null }, empty: null }));
  expect(await readLinks(file)).toEqual({ good: { url: meetup, at }, none: { url: null, at } });
});
