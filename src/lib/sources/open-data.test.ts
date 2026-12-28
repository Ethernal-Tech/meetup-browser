// The rows are shortened from what the sources gave on 25 December 2026.
import { describe, expect, test, vi } from "vitest";
import { readCcfddl } from "./ccfddl";
import { readDatabio } from "./databio";
import { readEthereum } from "./ethereum";
import { readRobotics } from "./robotics";
import { yamlList } from "./yaml";

/** One series with one conference, in the form of the file of ccfddl. */
const series = (conf: Record<string, string>, sub = "AI") =>
  `- title: AAAI
  description: AAAI Conference on Artificial Intelligence
  sub: ${sub}
  dblp: aaai
  confs:
  - year: ${conf.year ?? "2027"}
    id: ${conf.id ?? "aaai27"}
    link: ${JSON.stringify(conf.link ?? "https://aaai.org/conference/aaai/aaai-27/")}
    timeline:
    - deadline: '2026-07-31 23:59:59'
    timezone: UTC-12
    date: ${JSON.stringify(conf.date ?? "February 16-23, 2027")}
    place: ${JSON.stringify(conf.place ?? "Montreal, Canada")}
`;
const ccfddl = (conf: Record<string, string> = {}, sub?: string) => readCcfddl(series(conf, sub), 2026);

const databioRow = {
  name: "ACM BCB",
  full_name: "18th ACM BCB",
  year: 2027,
  location: "Boston, MA",
  start_date: "2027-08-10",
  end_date: "2027-08-13",
  link: "https://acmbcb.hosting.acm.org/",
  id: "acm-bcb-2027",
};
const databio = (row: object = {}) => readDatabio([JSON.stringify([{ ...databioRow, ...row }])]);

const roboticsRow = {
  shortName: "RPIC",
  name: "International Conference on Robot Perception and Intelligent Control",
  start: "2027-01-22",
  end: "2027-01-24",
  deadline: "2026-12-22",
  city: "Tokyo",
  country: "Japan",
  link: "https://www.icrpic.org/",
  type: "Conference",
};
const robotics = (row: object = {}) => readRobotics([JSON.stringify([{ ...roboticsRow, ...row }])]);

const ethereumRow = {
  series: "ethdenver",
  title: "ETHDenver 2027",
  link: "https://ethdenver.com/",
  startDate: "2027-02-17",
  endDate: "2027-02-21",
  city: "Denver",
  country: "US",
};
const ethereum = (row: object = {}) => readEthereum(JSON.stringify([{ ...ethereumRow, ...row }]));

test("reads a conference of each open source", () => {
  const read = [ccfddl(), databio(), robotics(), ethereum()];
  expect(read.map(({ problems }) => problems)).toEqual([[], [], [], []]);
  expect(read.flatMap(({ events }) => events)).toEqual([
    expect.objectContaining({
      sourceId: "ccfddl",
      kind: "conference",
      title: "AAAI 2027",
      description: "AAAI Conference on Artificial Intelligence",
      startsAt: "2027-02-16",
      endsAt: "2027-02-23",
      city: "Montreal",
      country: "CA",
      format: "in-person",
      topics: ["ai"],
      url: "https://aaai.org/conference/aaai/aaai-27/",
    }),
    expect.objectContaining({
      sourceId: "databio",
      title: "ACM BCB 2027",
      startsAt: "2027-08-10",
      endsAt: "2027-08-13",
      city: "Boston",
      country: "US",
      format: "in-person",
      topics: null,
      url: "https://acmbcb.hosting.acm.org/",
    }),
    expect.objectContaining({
      sourceId: "robotics",
      title: "International Conference on Robot Perception and Intelligent Control 2027",
      startsAt: "2027-01-22",
      endsAt: "2027-01-24",
      city: "Tokyo",
      country: "JP",
      topics: ["robotics"],
      url: "https://www.icrpic.org/",
    }),
    expect.objectContaining({
      sourceId: "ethereum",
      title: "ETHDenver 2027",
      startsAt: "2027-02-17",
      endsAt: "2027-02-21",
      city: "Denver",
      country: "US",
      topics: ["blockchain"],
      url: "https://ethdenver.com/",
    }),
  ]);
});

test.each([
  ["February 4-7, 2027", "2027-02-04", "2027-02-07"],
  ["May 31-June 2, 2027", "2027-05-31", "2027-06-02"],
  ["June 28 - July 1, 2027", "2027-06-28", "2027-07-01"],
  ["January 21-24 (in-person) and 27-28 (virtual), 2027", "2027-01-21", "2027-01-24"],
  ["Jan 6 - 8, 2027", "2027-01-06", "2027-01-08"],
  ["FEBRUARY 23-25, 2027", "2027-02-23", "2027-02-25"],
  ["Sep. 14-18, 2027", "2027-09-14", "2027-09-18"],
  ["Sept 14–18, 2027", "2027-09-14", "2027-09-18"],
  ["November 22-26 2027", "2027-11-22", "2027-11-26"],
  ["October 4-6 and 14-15, 2027", "2027-10-04", "2027-10-06"],
  ["December 6-9, 2027 (To be confirmed)", "2027-12-06", "2027-12-09"],
  ["December 8-10 (Sydney), December 9-11 (Atlanta and Paris), 2027", "2027-12-08", "2027-12-10"],
  ["May 31 and June 2-4, 2027", "2027-05-31", null],
  ["March 5, 2027", "2027-03-05", null],
])("reads the written ranges: %s", (date, start, end) => {
  const { events, problems } = ccfddl({ date });
  expect(problems).toEqual([]);
  expect(events[0]).toMatchObject({ startsAt: start, endsAt: end });
});

test.each([
  ["Virtual", { format: "online", city: null, country: null }],
  ["Online", { format: "online", city: null, country: null }],
  ["London, UK (Hybrid)", { format: "hybrid", city: "London", country: "GB" }],
  ["Bruges, Belgium and Online", { format: "hybrid", city: "Bruges", country: "BE" }],
  ["Danang, Vietnam / Online", { format: "hybrid", city: "Danang", country: "VN" }],
  ["Denver, Colorado, United States", { format: "in-person", city: "Denver", country: "US" }],
  ["SAN FRANCISCO, CA", { format: "in-person", city: "SAN FRANCISCO", country: "US" }],
  ["Memorial Auditorium, Stanford, Palo Alto, CA", { format: "in-person", city: "Stanford", country: "US" }],
  ["Singapore", { format: "in-person", city: null, country: "SG" }],
  ["Anaheim, California", { format: "in-person", city: "Anaheim", country: "US" }],
  ["Salt Lake City, Utah", { format: "in-person", city: "Salt Lake City", country: "US" }],
  ["Tbilisi, Georgia", { format: "in-person", city: "Tbilisi", country: "GE" }],
])("reads the place of ccfddl: %s", (place, expected) => {
  expect(ccfddl({ place }).events[0]).toMatchObject(expected);
});

test("takes the topic that ccfddl gives a series, and no past year", () => {
  expect(ccfddl({}, "SE").events[0]!.topics).toEqual(["software"]);
  expect(ccfddl({}, "SC").events[0]!.topics).toEqual(["security"]);
  expect(ccfddl({}, "DB").events[0]!.topics).toBeNull();
  expect(ccfddl({ year: "2025", date: "February 4-7, 2025" })).toEqual({ events: [], problems: [] });
});

test("leaves out hackathons and popups of ethereum.org, and reads what is online", () => {
  expect(ethereum({ type: "hackathon" })).toEqual({ events: [], problems: [] });
  expect(ethereum({ type: "popup" })).toEqual({ events: [], problems: [] });
  expect(ethereum({ online: true, city: undefined, country: undefined }).events[0]).toMatchObject({
    format: "online",
    city: null,
    country: null,
  });
});

test("an end before the start is left out of the robotics list", () => {
  const { events, problems } = robotics({ end: "2026-01-24" });
  expect(problems).toEqual([]);
  expect(events[0]).toMatchObject({ startsAt: "2027-01-22", endsAt: null });
});

describe("a date that is none", () => {
  test.each(["TBD", "2027-03", "March 2027", ""])("is left out quietly: %j", (date) => {
    const read = [
      ccfddl({ date }),
      databio({ start_date: date }),
      robotics({ start: date }),
      ethereum({ startDate: date }),
    ];
    expect(read).toEqual(Array(4).fill({ events: [], problems: [] }));
  });

  test("is left out quietly when it is missing", () => {
    const read = [databio({ start_date: undefined }), robotics({ start: null }), ethereum({ startDate: undefined })];
    expect(read).toEqual(Array(3).fill({ events: [], problems: [] }));
  });

  test("is a problem when there is no such day", () => {
    const read = [
      ccfddl({ date: "February 30, 2027" }),
      ccfddl({ date: "the first week of May, 2027" }),
      databio({ start_date: "2027-02-30" }),
      robotics({ start: "soon" }),
      ethereum({ startDate: "2027-13-01" }),
    ];
    for (const { events, problems } of read) {
      expect(events).toEqual([]);
      expect(problems).toHaveLength(1);
    }
  });
});

test("hostile rows do not stop the others", () => {
  const long = "a, ".repeat(40_000);
  const rows = [
    null,
    "text",
    { ...roboticsRow, name: "<img src=x onerror=alert(1)>", link: "javascript:alert(1)" },
    { ...roboticsRow, name: "Long place", city: long, country: long, start: " ".repeat(100_000) },
    { ...roboticsRow, name: { toString: "no" } },
    roboticsRow,
  ];
  const began = Date.now();
  const read = [
    readRobotics([JSON.stringify(rows), "{}", "<html>"]),
    ccfddl({ place: long, link: "javascript:alert(1)" }),
    ccfddl({ date: "January 1" + " - ".repeat(30_000) }),
    databio({ location: long }),
  ];
  expect(Date.now() - began).toBeLessThan(2_000);
  expect(read[0]!.events.map(({ title }) => title)).toContain(`${roboticsRow.name} 2027`);
  for (const { events } of read) {
    for (const event of events) {
      expect(event.url).toMatch(/^https?:/);
      expect((event.city ?? "").length).toBeLessThanOrEqual(200);
    }
  }
  expect(read[1]!.events).toEqual([]);
  expect(read[3]!.events[0]).toMatchObject({ city: null, country: null });
});

// The search for doubled keys is what takes minutes, so it is checked here without a clock too.
test("a doubled key is not searched for", () => {
  expect(yamlList("- a: 1\n  a: 2\n")).toEqual([{ a: "2" }]);
});

test("a hostile list is read quietly", { timeout: 30_000 }, () => {
  const said = [
    vi.spyOn(console, "warn"),
    vi.spyOn(console, "log"),
    vi.spyOn(process, "emitWarning"),
  ];
  const began = Date.now();
  const manyKeys = `- {${Array.from({ length: 50_000 }, (_, i) => `k${i}: 1`).join(", ")}}`;
  expect(readCcfddl(manyKeys, 2026).events).toEqual([]);
  // A key that is a list would make the parser warn, and can make it take hours.
  expect(() => readCcfddl("- ? [a, b]\n  : c\n", 2026)).toThrow();
  expect(() => readCcfddl("{", 2026)).toThrow();
  expect(() => readCcfddl("title: A", 2026)).toThrow("not a list");
  // Under a second alone, and seconds on a busy machine. A search for doubled keys takes most of a minute.
  expect(Date.now() - began).toBeLessThan(20_000);
  for (const spy of said) expect(spy).not.toHaveBeenCalled();
});

test("a long run of spaces in a place costs no time", () => {
  const spaces = `${" ".repeat(100_000)}x`;
  const began = Date.now();
  expect(ccfddl({ place: spaces }).events[0]).toMatchObject({ city: null, country: null });
  expect(databio({ location: spaces }).events[0]).toMatchObject({ city: null, country: null });
  expect(Date.now() - began).toBeLessThan(2_000);
});

test("a range that names two years is a fault, not a day a year late", () => {
  const { events, problems } = ccfddl({ date: "December 30, 2027-January 2, 2028" });
  expect(events).toEqual([]);
  expect(problems).toHaveLength(1);
});

test("a series without a name and a conference without a year are faults", () => {
  const conference = "  - {id: a, link: 'https://a.example/', date: 'March 5, 2027'";
  for (const yaml of [
    `- confs:\n${conference}, year: 2027}\n`,
    `- title: [a, b]\n  confs:\n${conference}, year: 2027}\n`,
    `- title: AAAI\n  confs:\n${conference}}\n`,
  ]) {
    const { events, problems } = readCcfddl(yaml, 2026);
    expect(events).toEqual([]);
    expect(problems).toHaveLength(1);
  }
});

test("the long name of a series is cleaned once, however many conferences it has", () => {
  const confs = Array.from(
    { length: 5_000 },
    (_, i) => `  - {year: 2027, id: a${i}, link: 'https://a.example/${i}', date: 'March 5, 2027'}`,
  ).join("\n");
  const began = Date.now();
  const { events } = readCcfddl(`- title: A\n  description: ${"word ".repeat(19_000)}\n  confs:\n${confs}\n`, 2026);
  expect(events).toHaveLength(5_000);
  expect(Date.now() - began).toBeLessThan(5_000);
});

test.each([
  ["an alias, which the lists do not use", "- &a x\n- *a\n"],
  ["a file far larger than the list is", `# ${"a".repeat(2_000_000)}\n- title: A\n`],
  ["a line full of faults", `[${",".repeat(200_000)}`],
  ["keys that are lists beside many anchors", `- [${"&a x, ".repeat(100_000)}x]\n- {${"[]: x, ".repeat(100_000)}}\n`],
])(
  "refuses %s, at once",
  (_, yaml) => {
    const began = Date.now();
    expect(() => readCcfddl(yaml, 2026)).toThrow();
    // Seconds on a busy machine. The slow paths that these close took minutes.
    expect(Date.now() - began).toBeLessThan(20_000);
  },
  30_000,
);

test("a row that is nothing is named", () => {
  const rows = JSON.stringify([null, "text"]);
  for (const reading of [readDatabio([rows]), readRobotics([rows]), readEthereum(rows)]) {
    expect(reading.problems).toEqual(["row 1 cannot be read", "row 2 cannot be read"]);
  }
});

test("the topic of a series is worked out once, and only from a text", () => {
  const confs = Array.from(
    { length: 5_000 },
    (_, i) => `  - {year: 2027, id: a${i}, link: 'https://a.example/${i}', date: 'March 5, 2027'}`,
  ).join("\n");
  const began = Date.now();
  const { events } = readCcfddl(`- title: A\n  sub: [AI, ${"a,".repeat(200_000)}a]\n  confs:\n${confs}\n`, 2026);
  expect(events).toHaveLength(5_000);
  expect(Date.now() - began).toBeLessThan(5_000);
  expect(ccfddl({}, "[AI]").events[0]!.topics).toBeNull();
});
