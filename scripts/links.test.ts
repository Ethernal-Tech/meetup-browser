import { expect, test, vi } from "vitest";
import { newEvent } from "../src/lib/events/new-event";
import type { ListedEvent } from "../src/lib/events/types";
import { directLinks } from "./links";

function event(name: string, url = `https://dev.events/conferences/${name}`): ListedEvent {
  const made = newEvent({ key: url, sourceId: "dev-events", kind: "meetup", title: name, startsAt: "2027-01-06", url, provider: "dev.events" });
  if (!made.ok) throw new Error(made.problems.join());
  return made.event;
}

/** As dev.events writes it when it cannot show the other site in a frame. */
const page = (href: string) =>
  `<a href="/">dev.events</a> <p>preview is not available. <a class="has-text-grey-light"\n        href="${href}" target="_blank" rel="nofollow noopener noreferrer">Visit</a> website.</p>`;

const answers = (html: string) => vi.fn(async () => Buffer.from(html));
const meetup = "https://www.meetup.com/code-mavens/events/317894175/";

test("an event links straight to the page that holds it", async () => {
  const listed = event("nix-317894175");
  const get = answers(page(meetup));
  const { events } = await directLinks([listed], [], get);
  expect(events).toEqual([{ ...listed, url: meetup, provider: "Meetup" }]);
  expect(get.mock.calls).toEqual([["https://dev.events/conferences/nix-317894175"]]);
});

test("the address is read as HTML writes it", async () => {
  const { events } = await directLinks([event("a")], [], answers(page("https://voxel51.com/events/a?x=1&amp;y=2")));
  expect(events[0]).toMatchObject({ url: "https://voxel51.com/events/a?x=1&y=2", provider: null });
});

test("a page is read only until its address is known", async () => {
  const listed = event("nix-317894175");
  const get = answers("");
  const { events } = await directLinks([listed], [{ ...listed, url: meetup, provider: "Meetup" }], get);
  expect(events[0]).toMatchObject({ url: meetup, provider: "Meetup" });
  expect(get).not.toHaveBeenCalled();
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
    "/conferences/another",
  ]) {
    const listed = event("a");
    const { events } = await directLinks([listed], [], answers(page(href)));
    expect(events, href).toEqual([listed]);
    // Nor from what was kept, which could have been changed.
    const kept = await directLinks([listed], [{ ...listed, url: href }], answers(""));
    expect(kept.events, href).toEqual([listed]);
  }
});

test("a page without the link leaves the event as it is", async () => {
  const listed = event("a");
  const { events, problems } = await directLinks([listed], [], answers('<iframe src="https://principal.dev"></iframe>'));
  expect(events).toEqual([listed]);
  expect(problems).toEqual([]);
});

test("only the event pages of dev.events are asked for", async () => {
  const get = answers(page(meetup));
  const odd = ["https://example.com/conferences/a", "http://dev.events/conferences/b", "https://dev.events/meetups/c", "https://dev.events.evil.example/conferences/d"];
  const listed = odd.map((url, i) => event(`e${i}`, url));
  expect((await directLinks(listed, [], get)).events).toEqual(listed);
  expect(get).not.toHaveBeenCalled();
});

test("pages that cannot be read leave their links, and after many in a row no more are asked for", async () => {
  const listed = Array.from({ length: 30 }, (_, i) => event(`e${i}`));
  const get = vi.fn(async (): Promise<Buffer> => {
    throw new Error("HTTP 429 of dev.events");
  });
  const { events, problems } = await directLinks(listed, [], get);
  expect(events).toEqual(listed);
  expect(get).toHaveBeenCalledTimes(20);
  expect(problems).toEqual(["dev-events: 20 event pages cannot be read, so no more were asked for"]);
});

test("one run asks for a limited number of pages", async () => {
  const listed = Array.from({ length: 700 }, (_, i) => event(`e${i}`));
  const get = answers(page(meetup));
  const { problems } = await directLinks(listed, [], get);
  expect(get).toHaveBeenCalledTimes(600);
  expect(problems).toEqual(["dev-events: 100 event pages wait for the next run"]);
});
