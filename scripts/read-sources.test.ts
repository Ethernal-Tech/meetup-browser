import { mkdtemp, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, test, vi } from "vitest";
import type { Reading } from "../src/lib/sources/gather";
import { readSources } from "./read-sources";

const now = new Date("2026-12-25T00:00:00Z");
const meetup = (id: string) =>
  `<script type="application/ld+json">${JSON.stringify({
    "@type": "EducationEvent",
    name: id,
    startDate: "2027-01-19T00:00:00.000+00:00",
    url: `https://dev.events/conferences/${id}`,
  })}</script>`;

test("a source that fails does not stop the others, and a page that fails is named", async () => {
  const read = await readSources(now, async (url) => {
    const country = /meetups\/EU\/(..)$/.exec(url)?.[1];
    if (!country || country === "HR") throw new Error("HTTP 500");
    return Buffer.from(country === "ME" ? "<html>" : meetup(country));
  });
  expect(read.owasp).toBeInstanceOf(Error);
  const meetups = read["dev-events"];
  if (meetups instanceof Error) throw meetups;
  expect(meetups.events).toHaveLength(8);
  expect(meetups.partial).toBe(true);
  expect(meetups.problems).toEqual([
    "the page of HR has no events or cannot be read",
    "the page of ME has no events or cannot be read",
  ]);
});

test("a page without events does not make the reading a part", async () => {
  const read = await readSources(now, async (url) => {
    const country = /meetups\/EU\/(..)$/.exec(url)?.[1];
    if (!country) throw new Error("HTTP 500");
    return Buffer.from(country === "ME" ? "<html>" : meetup(country));
  });
  const meetups = read["dev-events"];
  if (meetups instanceof Error) throw meetups;
  expect(meetups.partial).toBe(false);
});

test("a source of which nothing can be used has failed", async () => {
  const read = await readSources(now, async () => Buffer.from('[{"id":"1","name":"A"}]'));
  expect(read["linux-foundation"]).toEqual(new Error("it has no usable events"));
});

const databio = (year: string) =>
  JSON.stringify([
    { id: `a-${year}`, name: "A", location: "Boston, MA", start_date: `${year}-05-01`, link: "https://a.example/" },
  ]);
const robotics = (year: string) =>
  JSON.stringify([{ name: "R", start: `${year}-05-01`, country: "Japan", link: "https://r.example/" }]);

describe("a year that is not there yet", () => {
  const read = (failure: string) =>
    readSources(now, async (url) => {
      const year = /(\d{4})(\.json)?$/.exec(url)?.[1];
      if (year === "2027") throw new Error(failure);
      if (url.includes("databio")) return Buffer.from(databio(year!));
      if (url.includes("AwesomeRobotics")) return Buffer.from(robotics(year!));
      throw new Error("HTTP 500 of another");
    });

  test("is no fault when the address is not found", async () => {
    const found = await read("HTTP 404 of host");
    for (const id of ["databio", "robotics"] as const) {
      expect(found[id]).toMatchObject({ partial: false, problems: [] });
      expect((found[id] as Reading).events).toHaveLength(1);
    }
  });

  test("makes the reading a part when it fails in another way", async () => {
    const found = await read("HTTP 500 of host");
    for (const id of ["databio", "robotics"] as const) {
      expect(found[id]).toMatchObject({ partial: true, problems: ["the list of 2027 cannot be read"] });
    }
  });

  test("leaves no source when every year fails", async () => {
    const found = await readSources(now, async () => {
      throw new Error("HTTP 500 of host");
    });
    expect(found.databio).toEqual(new Error("HTTP 500 of host"));
    expect(found.robotics).toEqual(new Error("HTTP 500 of host"));
  });
});

describe("the EU agencies", () => {
  const feeds = [
    "https://cinea.ec.europa.eu/node/4/rss_en",
    "https://eic.ec.europa.eu/node/4/rss_en",
    "https://energy.ec.europa.eu/node/4/rss_en",
    "https://www.clean-hydrogen.europa.eu/node/4/rss_en",
  ];
  const page =
    "<h2>Practical information</h2><dl><dt>When</dt><dd>Friday 29 January 2027, 08:30 - 14:30 (CET)</dd></dl>";
  const feed = (...links: string[]) =>
    `<rss><channel>${links.map((link) => `<item><title>A day at ${link}</title><link>${link}</link></item>`).join("")}</channel></rss>`;

  /** Each feed lists one page, or what `lists` says. */
  const read = async (lists: (host: string) => string[] | Error | null) => {
    const asked: string[] = [];
    const sizes = new Set<number | undefined>();
    const found = await readSources(now, async (url, limit) => {
      if (!/europa/.test(url)) throw new Error("HTTP 500 of another");
      asked.push(url);
      sizes.add(limit?.largest);
      if (!feeds.includes(url)) return Buffer.from(page);
      const host = new URL(url).hostname;
      const links = lists(host) ?? [`https://${host}/events/one_en`];
      if (links instanceof Error) throw links;
      return Buffer.from(feed(...links));
    });
    const reading = found["eu-agencies"] as Reading;
    return { reading, sizes, pages: asked.filter((url) => !feeds.includes(url)) };
  };

  test("reads the pages that the four feeds name", async () => {
    const { reading, pages } = await read(() => null);
    expect(pages).toHaveLength(4);
    expect(reading).toMatchObject({ partial: false, problems: [] });
    expect(reading.events).toHaveLength(4);
  });

  test("a long feed is cut", async () => {
    const many = Array.from({ length: 5_000 }, (_, i) => `https://eic.ec.europa.eu/events/${i}_en`);
    const { reading, pages } = await read((host) => (host === "eic.ec.europa.eu" ? many : []));
    expect(pages).toHaveLength(30);
    expect(reading.partial).toBe(true);
    expect(reading.problems).toContain("the feed of eic.ec.europa.eu has more than 30 events");
  });

  test("only links of the Union are followed", async () => {
    const bad = [
      "http://eic.ec.europa.eu/a_en",
      "https://europa.eu.evil.com/a_en",
      "https://evileuropa.eu/a_en",
      "file:///etc/passwd",
      "https://user:secret@eic.ec.europa.eu/a_en",
      "not an address",
    ];
    const good = "https://eic.ec.europa.eu/events/one_en";
    const { reading, pages } = await read((host) => (host === "eic.ec.europa.eu" ? [...bad, good] : [good]));
    expect(pages).toEqual([good]);
    expect(reading.events).toHaveLength(1);
    expect(reading.problems).toHaveLength(bad.length);
    expect(reading.partial).toBe(false);
  });

  test("one feed down is a partial reading", async () => {
    const { reading } = await read((host) =>
      host === "cinea.ec.europa.eu" ? new Error("HTTP 500 of host") : null,
    );
    expect(reading.events).toHaveLength(3);
    expect(reading.partial).toBe(true);
    expect(reading.problems).toEqual(["the feed of cinea.ec.europa.eu cannot be read"]);
  });

  test("a page that is no feed makes the reading a part", async () => {
    const found = await readSources(now, async (url) => {
      const host = new URL(url).hostname;
      if (url.endsWith("/rss_en") && host === "cinea.ec.europa.eu") return Buffer.from("<html>Back soon");
      if (url.endsWith("/rss_en")) return Buffer.from(feed(`https://${host}/a_en`));
      if (!host.endsWith("europa.eu")) throw new Error("HTTP 500");
      return Buffer.from(page);
    });
    const reading = found["eu-agencies"] as Reading;
    expect(reading.partial).toBe(true);
    expect(reading.problems).toEqual(["the feed of cinea.ec.europa.eu names no event"]);
  });

  test("events come in the order of the feeds, whichever page answers first", async () => {
    const found = await readSources(now, async (url) => {
      const host = new URL(url).hostname;
      if (url.endsWith("/rss_en")) return Buffer.from(feed(`https://${host}/a_en`));
      if (!host.endsWith("europa.eu")) throw new Error("HTTP 500");
      if (host.startsWith("cinea")) await new Promise((resolve) => setTimeout(resolve, 20));
      return Buffer.from(page);
    });
    const reading = found["eu-agencies"] as Reading;
    expect(reading.events.map(({ url }) => new URL(url).hostname)).toEqual(
      feeds.map((address) => new URL(address).hostname),
    );
  });

  test("a page is asked for once, however often it is named", async () => {
    const one = "https://eic.ec.europa.eu/events/one_en";
    const { pages } = await read(() => [one, one]);
    expect(pages).toEqual([one]);
  });

  test("asks for no large answer", async () => {
    const { sizes } = await read(() => null);
    expect([...sizes]).toEqual([1_000_000]);
  });

  test("stops asking for pages after five minutes", async () => {
    let clock = 0;
    const time = vi.spyOn(Date, "now").mockImplementation(() => clock);
    const many = Array.from({ length: 30 }, (_, i) => `https://eic.ec.europa.eu/events/${i}_en`);
    const asked: string[] = [];
    const found = await readSources(now, async (url) => {
      if (!/europa/.test(url)) throw new Error("HTTP 500 of another");
      if (url.endsWith("/rss_en")) return Buffer.from(url.includes("eic.") ? feed(...many) : feed());
      asked.push(url);
      // A page that takes a minute.
      clock += 60_000;
      return Buffer.from(page);
    });
    time.mockRestore();
    const reading = found["eu-agencies"] as Reading;
    expect(asked).toHaveLength(5);
    expect(reading.partial).toBe(true);
    expect(reading.problems).toContain("25 pages of eic.ec.europa.eu were not read in time");
  });

  test("a page that cannot be read makes the reading a part", async () => {
    const found = await readSources(now, async (url) => {
      const host = new URL(url).hostname;
      if (url.endsWith("/rss_en")) return Buffer.from(feed(`https://${host}/a_en`, `https://${host}/b_en`));
      if (url.endsWith("/b_en") || !host.endsWith("europa.eu")) throw new Error("HTTP 500");
      return Buffer.from(page);
    });
    const reading = found["eu-agencies"] as Reading;
    expect(reading.partial).toBe(true);
    expect(reading.events).toHaveLength(4);
    expect(reading.problems).toHaveLength(4);
  });
});

describe("our own list", () => {
  const none = async (): Promise<Buffer> => {
    throw new Error("HTTP 500 of another");
  };
  const listOf = async (text: string) => {
    const file = path.join(await mkdtemp(path.join(os.tmpdir(), "local-")), "list.json");
    await writeFile(file, text);
    return (await readSources(now, none, file)).local;
  };

  test("is read from the repository, without the network", async () => {
    const found = (await readSources(now, none)).local as Reading;
    expect(found.problems).toEqual([]);
  });

  test("our list may be empty", async () => {
    expect(await listOf("[]")).toEqual({ events: [], problems: [] });
  });

  test("a broken file is a failure", async () => {
    expect(await listOf("[")).toBeInstanceOf(Error);
  });
});
