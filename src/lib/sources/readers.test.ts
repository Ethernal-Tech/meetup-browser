// The rows are shortened from what the sources gave on 25 December 2026.
import { describe, expect, test, vi } from "vitest";
import { readConfsTech } from "./confs-tech";
import { readDevEvents } from "./dev-events";
import { readDevelopersEvents } from "./developers-events";
import { readLinuxFoundation } from "./linux-foundation";
import { readOwasp } from "./owasp";

describe("confs.tech", () => {
  const conference = {
    name: "ConFoo Montreal",
    url: "https://confoo.ca/en/2027",
    startDate: "2027-02-24",
    endDate: "2027-02-26",
    city: "Montreal",
    country: "Canada",
    online: false,
    locales: "EN,FR",
    cfpEndDate: "2026-09-20",
  };
  const read = (row: object, file = "conferences/2027/general.json") =>
    readConfsTech(new Map([[file, JSON.stringify([row])]]));

  test("a conference in one place", () => {
    const { events, problems } = read(conference);
    expect(problems).toEqual([]);
    expect(events).toEqual([
      expect.objectContaining({
        kind: "conference",
        title: "ConFoo Montreal",
        startsAt: "2027-02-24",
        endsAt: "2027-02-26",
        city: "Montreal",
        country: "CA",
        format: "in-person",
        // The first one is the main one.
        language: "en",
        topics: null,
        url: "https://confoo.ca/en/2027",
        sourceId: "confs-tech",
      }),
    ]);
  });

  test("online, with and without a place", () => {
    expect(read({ ...conference, online: true }).events[0]!.format).toBe("hybrid");
    const { city, country, ...online } = { ...conference, online: true };
    expect([city, country]).toEqual(["Montreal", "Canada"]);
    expect(read(online).events[0]).toMatchObject({ format: "online", city: null, country: null });
  });

  test("the state stays out of the name of the city", () => {
    expect(read({ ...conference, city: "Santa Clara, CA", country: "U.S.A." }).events[0]).toMatchObject({
      city: "Santa Clara",
      country: "US",
    });
  });

  test("the files say the topics, and an event of two files comes once", () => {
    const rows = JSON.stringify([conference]);
    const { events } = readConfsTech(
      new Map([
        ["conferences/2027/security.json", rows],
        ["conferences/2027/devops.json", rows],
        ["conferences/2027/general.json", rows],
      ]),
    );
    expect(events.map(({ topics }) => topics)).toEqual([["security", "cloud"]]);
  });

  test("a file that is not JSON does not stop the others", () => {
    const { events, problems } = readConfsTech(
      new Map([
        ["conferences/2027/php.json", "<html>"],
        ["conferences/2027/general.json", JSON.stringify([conference])],
      ]),
    );
    expect(events).toHaveLength(1);
    expect(problems).toEqual(['"conferences/2027/php.json" is not a list']);
  });
});

describe("developers.events", () => {
  const conference = {
    name: "SnowCamp 2027",
    date: [Date.UTC(2027, 0, 14), Date.UTC(2027, 0, 16)],
    hyperlink: "https://snowcamp.io/",
    location: "Grenoble (France)",
    city: "Grenoble",
    country: "France",
    misc: "<a href='x'>",
    status: "open",
    tags: [
      { key: "language", value: "french" },
      { key: "tech", value: "ai" },
      { key: "topic", value: "cybersecurity" },
      { key: "topic", value: "community" },
    ],
  };
  const read = (row: object) => readDevelopersEvents(JSON.stringify([row]));

  test("a conference in one place", () => {
    const { events, problems } = read(conference);
    expect(problems).toEqual([]);
    expect(events).toEqual([
      expect.objectContaining({
        kind: "conference",
        title: "SnowCamp 2027",
        startsAt: "2027-01-14",
        endsAt: "2027-01-16",
        city: "Grenoble",
        country: "FR",
        format: "in-person",
        language: "fr",
        topics: ["ai", "security"],
        description: null,
      }),
    ]);
  });

  test("one day has no end", () => {
    expect(read({ ...conference, date: [Date.UTC(2027, 0, 14)] }).events[0]).toMatchObject({
      startsAt: "2027-01-14",
      endsAt: null,
    });
  });

  test("online, and in a place and online", () => {
    const online = { ...conference, location: "Online", city: "Online", country: "Online" };
    expect(read(online).events[0]).toMatchObject({ format: "online", city: null, country: null });
    expect(read({ ...conference, location: "Grenoble (France) & Online" }).events[0]!.format).toBe("hybrid");
  });

  test("an unknown country is named, and the event stays", () => {
    const { events, problems } = read({ ...conference, country: "Atlantis" });
    expect(events[0]!.country).toBeNull();
    expect(problems).toEqual(['"SnowCamp 2027": unknown country "Atlantis"']);
  });

  test("an answer that is not a list is an error", () => {
    expect(() => readDevelopersEvents('{"error":1}')).toThrow("not a list");
  });
});

describe("Linux Foundation", () => {
  const event = {
    id: 330221,
    name: "Open Source Summit India",
    description: "Where open source developers &amp; maintainers gather.",
    date_start: "2027/6/8",
    date_end: "2027/06/09",
    external_url: "",
    location: { city: "Mumbai", region: "", country: "India", virtual: false },
    url: "https://events.linuxfoundation.org/open-source-summit-india/",
  };
  const read = (row: object) => readLinuxFoundation(JSON.stringify([row]));

  test("a conference in one place", () => {
    const { events, problems } = read(event);
    expect(problems).toEqual([]);
    expect(events).toEqual([
      expect.objectContaining({
        kind: "conference",
        description: "Where open source developers & maintainers gather.",
        startsAt: "2027-06-08",
        endsAt: "2027-06-09",
        city: "Mumbai",
        country: "IN",
        format: "in-person",
        organizer: "Linux Foundation",
        url: "https://events.linuxfoundation.org/open-source-summit-india/",
      }),
    ]);
  });

  test("a virtual one, and one with a site of its own", () => {
    const virtual = { city: "", region: "", country: "", virtual: true };
    expect(read({ ...event, location: virtual }).events[0]).toMatchObject({ format: "online", city: null });
    expect(read({ ...event, external_url: "https://www.lfopensource.cn/x/" }).events[0]!.url).toBe(
      "https://www.lfopensource.cn/x/",
    );
  });

  test("rows without an id are named, and do not become one event", () => {
    const { events, problems } = read({ ...event, id: undefined });
    expect(events).toEqual([]);
    expect(problems).toEqual(['"Open Source Summit India": key: is missing']);
  });

  test("the id stays when the name changes", () => {
    expect(read({ ...event, name: "New" }).events[0]!.id).toBe(read(event).events[0]!.id);
  });
});

describe("OWASP", () => {
  const read = (lines: string) =>
    readOwasp(`- category: Global\n  description: Ours\n  events:\n    - name: ${lines.trim()}\n`);

  test("an event with its own page", () => {
    const { events, problems } = read(`OWASP Global AppSec EU 2027 - Vienna, Austria
      start-date: 2027-06-21
      dates: June 21-25, 2027
      url: https://owasp.glueup.com/event/1/
      optional-text: Two days of keynotes.   `);
    expect(problems).toEqual([]);
    expect(events).toEqual([
      expect.objectContaining({
        kind: "conference",
        title: "OWASP Global AppSec EU 2027 - Vienna, Austria",
        description: "Two days of keynotes.",
        startsAt: "2027-06-21",
        endsAt: "2027-06-25",
        city: "Vienna",
        country: "AT",
        topics: ["security"],
        organizer: "OWASP",
        url: "https://owasp.glueup.com/event/1/",
      }),
    ]);
  });

  test("without its own page it leads to the list of OWASP", () => {
    const { events } = read("OWASP Day\n      start-date: 2027-06-21\n      #url:");
    expect(events[0]).toMatchObject({ url: "https://owasp.org/events/", endsAt: null });
  });

  test("the last day may be in the next month", () => {
    const { events } = read("OWASP Day\n      start-date: 2027-04-30\n      dates: April 30 - May 2, 2027");
    expect(events[0]!.endsAt).toBe("2027-05-02");
  });

  test("when the two dates disagree, the event is left out", () => {
    const { events, problems } = read("OWASP Day\n      start-date: 2027-09-17\n      dates: September 20-24, 2027");
    expect(events).toEqual([]);
    expect(problems[0]).toMatch(/^"OWASP Day": startsAt: /);
  });

  test("two editions with one name are two events", () => {
    const { events } = read(`OWASP LASCON
      start-date: 2027-10-01
    - name: OWASP LASCON
      start-date: 2028-10-01`);
    expect(new Set(events.map(({ id }) => id)).size).toBe(2);
  });

  test("the YAML parser writes nothing into the log", () => {
    const warned = vi.spyOn(process, "emitWarning").mockImplementation(() => {});
    read("!x '##[add-mask]a'\n      start-date: 2027-10-01");
    expect(warned).not.toHaveBeenCalled();
    warned.mockRestore();
  });

  test("a virtual conference is online, and a name without a place says nothing", () => {
    expect(read("OWASP Virtual Conference\n      start-date: 2027-06-21").events[0]!.format).toBe("online");
    expect(read("OWASP LASCON\n      start-date: 2027-06-21").events[0]).toMatchObject({
      format: "unknown",
      city: null,
      country: null,
    });
  });
});

describe("dev.events", () => {
  const event = {
    "@context": "http://schema.org",
    "@type": "EducationEvent",
    name: "AWS User Group Nürnberg",
    eventAttendanceMode: "https://schema.org/MixedEventAttendanceMode",
    eventStatus: "https://schema.org/EventScheduled",
    description: "AWS meetup in Nurnberg, Germany and Online",
    startDate: "2027-01-19T00:00:00.000+00:00",
    endDate: "2027-01-19T00:00:00.000+00:00",
    url: "https://dev.events/conferences/aws-user-group-nuernberg-316666765",
    location: {
      "@type": "Place",
      address: { "@type": "PostalAddress", addressLocality: "Nurnberg", addressRegion: "Germany" },
    },
  };
  const page = (...items: unknown[]) =>
    `<html>${items.map((item) => `<script type="application/ld+json">${JSON.stringify(item)}</script>`).join("")}</html>`;

  test("only facts are taken, not the words of dev.events", () => {
    const { events, problems } = readDevEvents([page({ "@type": "BreadcrumbList" }, event)]);
    expect(problems).toEqual([]);
    expect(events).toEqual([
      expect.objectContaining({
        kind: "meetup",
        title: "AWS User Group Nürnberg",
        description: null,
        startsAt: "2027-01-19",
        endsAt: "2027-01-19",
        format: "hybrid",
        city: "Nurnberg",
        country: "DE",
        provider: "dev.events",
      }),
    ]);
  });

  test("a conference among the meetups is a conference", () => {
    const conference = { ...event, description: "Testing / QA conference in Belgrade, Serbia" };
    expect(readDevEvents([page(conference)]).events[0]!.kind).toBe("conference");
  });

  test("an hour is kept when there is one", () => {
    const timed = { ...event, startDate: "2027-01-19T18:00:00.000+01:00", endDate: undefined };
    expect(readDevEvents([page(timed)]).events[0]!.startsAt).toBe("2027-01-19T18:00:00+01:00");
  });

  test("an end without an hour is left out when the start has one", () => {
    const timed = { ...event, startDate: "2027-01-19T18:00:00.000+01:00" };
    expect(readDevEvents([page(timed)]).events[0]!.endsAt).toBeNull();
  });

  test("a cancelled one is left out, and one of two pages comes once", () => {
    const cancelled = { ...event, url: `${event.url}-2`, eventStatus: "https://schema.org/EventCancelled" };
    expect(readDevEvents([page(event, cancelled), page(event)]).events).toHaveLength(1);
  });

  test("events that differ only in the query are two", () => {
    const [one, two] = ["?id=1", "?id=2"].map((query) => ({ ...event, url: event.url + query }));
    expect(readDevEvents([page(one, two)]).events).toHaveLength(2);
  });

  test("a page without events is an error, because it always has some", () => {
    expect(() => readDevEvents(["<html></html>"])).toThrow("no events");
  });
});

describe("hostile answers", () => {
  const odd = { toString: 1 };
  const good = { name: "A", hyperlink: "https://a.dev", date: [Date.UTC(2027, 0, 14)], location: "", city: "", country: "" };

  test("a value of a wrong type does not stop the other rows", () => {
    const { events, problems } = readDevelopersEvents(
      JSON.stringify([{ ...good, name: odd }, { ...good, hyperlink: odd }, null, good]),
    );
    expect(events).toHaveLength(1);
    expect(problems).toHaveLength(3);
  });

  test("a text in place of a row is one problem", () => {
    const text = "x".repeat(3_000_000);
    expect(readDevelopersEvents(JSON.stringify([text, good])).problems).toEqual(["row 1 cannot be read"]);
    // A list of YAML may not be as long.
    expect(readOwasp(JSON.stringify([{ events: [text.slice(0, 1_000_000)] }])).problems).toEqual([
      "row 1 cannot be read",
    ]);
  });

  // Each of these took many seconds with a careless pattern. Under a second alone, more on a busy machine.
  test("long texts are read or refused at once", { timeout: 10_000 }, () => {
    const row = { id: 1, name: "<".repeat(90_000), location: {}, date_start: "", url: "" };
    readLinuxFoundation(JSON.stringify([row, { ...row, name: "<".repeat(5_000_000) }]));
    readOwasp(JSON.stringify([{ events: [{ name: " - a".repeat(100_000), "start-date": "2027-01-01" }] }]));
    const marks = "a" + "\u0301".repeat(200_000) + "\u0323".repeat(200_000);
    readLinuxFoundation(JSON.stringify([{ ...row, location: { country: marks } }]));
    const keys = Array.from({ length: 30_000 }, (_, i) => `k${i}: 1`);
    readOwasp(`- events:\n    - name: A\n      ${keys.join("\n      ")}`);
    for (const text of ["<script", "<script application/ld+json", "<script type='application/ld+json'>"]) {
      expect(() => readDevEvents([text.repeat(100_000)])).toThrow("no events");
    }
    expect(() => readDevEvents([`<script ${"application/ld+json".repeat(100_000)}`])).toThrow("no events");
  });
});
