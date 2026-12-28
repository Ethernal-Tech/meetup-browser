import { expect, test } from "vitest";
import { chosenText, filterGroups } from "../../components/events/filter-groups";
import { labelOf } from "./labels";
import { chosenFilters, facetOptions, listOf, onNow, pageOf, placeOptions, removals, whenText, written } from "./list";
import { defaultQuery, menuFacets, parseQuery, type Query } from "./query";
import { topics } from "./topics";
import type { MergedEvent } from "./types";

const clock = { today: "2026-12-25", zone: "Europe/Belgrade" };

function event(id: string, rest: Partial<MergedEvent> = {}): MergedEvent {
  return {
    id,
    kind: "meetup",
    title: `Event ${id}`,
    description: null,
    startsAt: "2027-01-10",
    endsAt: null,
    timezone: null,
    format: "unknown",
    city: null,
    country: null,
    venue: null,
    topics: null,
    language: null,
    organizer: null,
    provider: null,
    price: "unknown",
    url: `https://example.com/${id}`,
    sourceId: "owasp",
    alsoIn: [],
    ...rest,
  };
}

const events = [
  event("ai", { title: "Maintain AI", topics: ["ai"], format: "online", organizer: "Zed", price: "free" }),
  event("nis", { title: "Rust evening", startsAt: "2027-01-05T18:00:00+01:00", city: "Niš", country: "RS", format: "in-person", topics: ["software"], kind: "conference" }),
  event("berlin", { title: "Cloud days", startsAt: "2027-02-01", endsAt: "2027-02-03", city: "Berlin", country: "DE", format: "hybrid", topics: ["cloud", "ai"], organizer: "Ant", sourceId: "confs-tech", alsoIn: ["dev-events"] }),
  event("tokyo", { title: "Security con", startsAt: "2026-12-28", city: "Tokyo", country: "JP", format: "in-person" }),
  event("cooking", { title: "Cooking class", topics: [] }),
  event("gone", { title: "Old talk", startsAt: "2026-12-20" }),
];

const found = (search: string, list = events) =>
  listOf(list, parseQuery(new URLSearchParams(search)), clock).map(({ id }) => id);

test("shows what is to come, the soonest first, and never what belongs to no topic", () => {
  expect(found("")).toEqual(["tokyo", "nis", "ai", "berlin"]);
});

test("past events are those that are over for the visitor, the latest first", () => {
  const older = event("older", { startsAt: "2026-11-01" });
  expect(found("past=1", [...events, older])).toEqual(["gone", "older"]);
});

test.each([
  ["kind=conference", ["nis"]],
  ["topic=ai", ["ai", "berlin"]],
  ["topic=ai&topic=software", ["nis", "ai", "berlin"]],
  ["topic=-", ["tokyo"]],
  ["topic=ai&format=online", ["ai"]],
  ["format=hybrid", ["berlin"]],
  ["country=RS&country=DE", ["nis", "berlin"]],
  ["country=-", []],
  ["city=Ni%C5%A1", ["nis"]],
  ["price=free", ["ai"]],
  ["organizer=Ant", ["berlin"]],
  ["source=dev-events", ["berlin"]],
  ["where=online", ["ai", "berlin"]],
  ["where=region", ["nis"]],
  ["where=europe", ["nis", "berlin"]],
])("filters by %s", (search, ids) => {
  expect(found(search)).toEqual(ids);
});

test.each([
  ["ai", ["ai", "berlin"]],
  ["rus", ["nis"]],
  ["nis", ["nis"]],
  ["serbia", ["nis"]],
  ["cloud berlin", ["berlin"]],
  ["tain", []],
])("finds words that start with %s", (text, ids) => {
  expect(found(`text=${text}`)).toEqual(ids);
});

test.each([
  ["from=2027-01-01&to=2027-01-31", ["nis", "ai"]],
  ["from=2027-02-03", ["berlin"]],
  ["to=2026-12-31", ["tokyo"]],
  ["when=today", []],
  ["when=week", ["tokyo"]],
  ["when=month", ["tokyo", "nis", "ai"]],
])("keeps the days of %s", (search, ids) => {
  expect(found(search)).toEqual(ids);
});

test("the day of an event with an hour is the visitor's", () => {
  const late = event("late", { startsAt: "2026-12-25T23:30:00-05:00" });
  expect(found("when=today", [late])).toEqual([]);
  expect(listOf([late], parseQuery(new URLSearchParams("when=today")), { ...clock, zone: "America/New_York" })).toHaveLength(1);
});

test.each([
  ["title", ["berlin", "ai", "nis", "tokyo"]],
  ["kind", ["nis", "tokyo", "ai", "berlin"]],
  ["topic", ["ai", "berlin", "nis", "tokyo"]],
  ["format", ["berlin", "tokyo", "nis", "ai"]],
  ["place", ["berlin", "tokyo", "nis", "ai"]],
  ["source", ["berlin", "tokyo", "nis", "ai"]],
])("sorts by %s, what is not stated last", (column, ids) => {
  expect(found(`sort=${column}`)).toEqual(ids);
});

test("sorts by language", () => {
  const list = [
    event("a", { language: "sr", provider: "Meetup" }),
    event("b", { language: "en", provider: null }),
    event("c", { language: null, provider: "Luma" }),
  ];
  expect(found("sort=language", list)).toEqual(["b", "a", "c"]);
});

test.each(["constructor", "__proto__", "toString"])("a value from the address is only a word: %s", (value) => {
  expect(labelOf("format", value)).toBe(value);
  expect(labelOf("price", value)).toBe(value);
});

test("an event without a site of registration has its own", () => {
  expect(labelOf("provider", "-")).toBe("Own site");
});

test("sorts the other way round too, what is not stated still last", () => {
  expect(found("sort=language&dir=desc", [event("a", { language: "en" }), event("b"), event("c", { language: "sr" })])).toEqual(["c", "a", "b"]);
});

test("gives each filter its values, counted as if it were not set", () => {
  const query: Query = { ...defaultQuery, selected: { country: ["RS"], kind: [] } as Query["selected"] };
  expect(facetOptions(events, query, clock, "country")).toEqual([
    { value: "DE", label: "Germany", count: 1 },
    { value: "JP", label: "Japan", count: 1 },
    { value: "RS", label: "Serbia", count: 1 },
  ]);
  expect(facetOptions(events, query, clock, "format")).toEqual([
    { value: "hybrid", label: "Hybrid", count: 0 },
    { value: "in-person", label: "In person", count: 1 },
    { value: "unknown", label: "Not stated", count: 0 },
    { value: "online", label: "Online", count: 0 },
  ]);
});

test("a chosen value stays in its filter when nothing matches it", () => {
  const query = parseQuery(new URLSearchParams("city=Paris"));
  expect(facetOptions(events, query, clock, "city").find(({ value }) => value === "Paris")).toEqual({
    value: "Paris",
    label: "Paris",
    count: 0,
  });
});

test("cuts the list into pages, and a page that is not there is the last one", () => {
  const list = Array.from({ length: 60 }, (_, i) => event(String(i)));
  expect(pageOf(list, { ...defaultQuery, page: 2 })).toMatchObject({ page: 2, pages: 3, total: 60, from: 26, to: 50 });
  expect(pageOf(list, { ...defaultQuery, page: 9, size: 50 })).toMatchObject({ page: 2, pages: 2, from: 51, to: 60 });
  expect(pageOf([], defaultQuery)).toMatchObject({ page: 1, pages: 1, total: 0, from: 0, to: 0 });
});

test.each([
  [{ startsAt: "2027-03-10" }, "10 Mar 2027"],
  [{ startsAt: "2027-03-10", endsAt: "2027-03-12" }, "10 – 12 Mar 2027"],
  [{ startsAt: "2027-03-10T17:00:00Z" }, "10 Mar 2027, 18:00"],
  [{ startsAt: "2027-03-10T17:00:00Z", endsAt: "2027-03-10T19:00:00Z" }, "10 Mar 2027, 18:00"],
  [{ startsAt: "2027-12-31", endsAt: "2028-01-02" }, "31 Dec 2027 – 2 Jan 2028"],
])("says when in the visitor's zone: %o", (times, text) => {
  expect(whenText(event("a", times), "Europe/Belgrade")).toBe(text);
});

test.each([
  ["2027-03-09", "2027-03-11", true],
  ["2027-03-09", "2027-03-10", true],
  ["2027-03-10", "2027-03-12", false],
  ["2027-03-07", "2027-03-09", false],
  ["2027-03-09", null, false],
])("from %s to %s is on now, on 10 March: %s", (startsAt, endsAt, expected) => {
  expect(onNow(event("a", { startsAt, endsAt }), { today: "2027-03-10", zone: "UTC" })).toBe(expected);
});

test("places add up", () => {
  expect(found("where=online&country=DE")).toEqual(["ai", "berlin"]);
  expect(found("where=online&country=JP")).toEqual(["tokyo", "ai", "berlin"]);
  expect(found("where=online&where=region")).toEqual(["nis", "ai", "berlin"]);
  expect(found("where=region&country=JP&kind=conference")).toEqual(["nis"]);
});

test("every topic and format is listed", () => {
  const offered = facetOptions(events, defaultQuery, clock, "topic");
  expect(offered.map(({ value }) => value)).toEqual(expect.arrayContaining(Object.keys(topics)));
  expect(offered.find(({ value }) => value === "sales")).toEqual({ value: "sales", label: "Sales", count: 0, group: "Business" });
  expect(facetOptions([], defaultQuery, clock, "format")).toHaveLength(4);
});

test("counts each place as if no place were chosen", () => {
  const query = parseQuery(new URLSearchParams("where=region&country=JP"));
  expect(placeOptions(events, query, clock)).toEqual([
    { value: "online", label: "Online or hybrid", count: 2 },
    { value: "region", label: "Serbia & region", count: 1 },
    { value: "europe", label: "Europe", count: 2 },
  ]);
  expect(facetOptions(events, query, clock, "country").map(({ value, count }) => [value, count])).toEqual([
    ["DE", 1],
    ["JP", 1],
    ["RS", 1],
  ]);
});

test("online is not an unknown country", () => {
  const list = [event("web", { format: "online" }), event("hall", { format: "in-person" })];
  expect(facetOptions(list, defaultQuery, clock, "country")).toEqual([{ value: "-", label: "Not stated", count: 1 }]);
  expect(found("country=-", list)).toEqual(["hall"]);
});

test("says what each filter hides", () => {
  const query = parseQuery(new URLSearchParams("kind=meetup&text=zzz&topic=cloud&where=europe&from=2027-01-01"));
  expect(listOf(events, query, clock)).toEqual([]);
  const ways = removals(events, query, clock);
  expect(ways.map(({ label, count }) => [label, count])).toEqual([
    ["Type: Meetup", 0],
    ["Search: “zzz”", 1],
    ["Topic: Cloud & DevOps", 0],
    ["Place: Europe", 0],
    ["From: 1 Jan 2027", 0],
  ]);
  expect(ways[1]!.next).toEqual({ text: "" });
});

test("says that an event has no topic yet", () => {
  expect(labelOf("topic", "-")).toBe("No topic yet");
});

test("takes off one value of a filter, a period or an end at a time", () => {
  const query = parseQuery(new URLSearchParams("topic=cloud&topic=ai&country=DE&when=month"));
  const ways = removals(events, query, clock);
  expect(ways.map(({ label, count }) => [label, count])).toEqual([
    ["Topic: Cloud & DevOps", 0],
    ["Topic: AI & data", 0],
    ["Place: Germany", 1],
    ["When: Next 30 days", 1],
  ]);
  expect(ways[0]!.next).toEqual({ selected: { ...query.selected, topic: ["ai"] } });
  const to = removals(events, parseQuery(new URLSearchParams("to=2026-12-20")), clock);
  expect(to.map(({ label, count }) => [label, count])).toEqual([["To: 20 Dec 2026", 4]]);
});

test("counts many values of one filter as if each were taken off alone", () => {
  const many = Array.from({ length: 600 }, (_, i) =>
    event(String(i), {
      topics: i % 3 ? ["ai"] : ["cloud", "security"],
      country: i % 4 ? "RS" : "DE",
      format: i % 5 ? "in-person" : "online",
      city: `c${i % 120}`,
    }),
  );
  const values = (name: string, prefix = "") => Array.from({ length: 100 }, (_, i) => `${name}=${prefix}${i}`);
  const query = parseQuery(
    new URLSearchParams(
      ["topic=ai", "topic=cloud", "country=DE", "country=JP", "where=online", "where=europe", ...values("city", "c")].join("&"),
    ),
  );
  const ways = removals(many, query, clock);
  expect(ways).toHaveLength(106);
  for (const { next, count } of ways) expect(count).toBe(listOf(many, { ...query, ...next }, clock).length);
});

test("the menus offer each filter that is offered, once", () => {
  const inMenus = filterGroups.flatMap(({ parts }) => parts).filter((part) => part !== "time" && part !== "places");
  expect([...inMenus].sort()).toEqual([...menuFacets].sort());
});

test("a group of the panel says both ends of a range of days", () => {
  const query = parseQuery(new URLSearchParams("from=2027-01-01&to=2027-01-31&past=1"));
  expect(chosenText(query, ["time"])).toBe(`Past, From: ${written("2027-01-01")}, To: ${written("2027-01-31")}`);
});

const mixed = [
  event("both", { topics: ["ai", "health"] }),
  event("health", { startsAt: "2027-01-11", topics: ["health"] }),
  event("ai", { startsAt: "2027-01-12", topics: ["ai"] }),
  event("unsorted", { startsAt: "2027-01-13" }),
];

test("groups of topics narrow each other", () => {
  expect(found("topic=health&topic=ai", mixed)).toEqual(["both"]);
  expect(found("topic=health&topic=energy", mixed)).toEqual(["both", "health"]);
  expect(found("topic=health&topic=ai&topic=-", mixed)).toEqual(["both", "unsorted"]);
  expect(found("topic=health&topic=ai&topic=sales", mixed)).toEqual([]);
});

test("an unknown topic matches nothing", () => {
  expect(found("topic=toString", mixed)).toEqual([]);
  expect(found("topic=__proto__", mixed)).toEqual([]);
  expect(found("topic=nonsense&topic=ai", mixed)).toEqual(["both", "ai"]);
  expect(found("topic=nonsense&topic=-", mixed)).toEqual(["unsorted"]);
});

test("a topic is counted without the choices of its own group", () => {
  const offered = facetOptions(mixed, parseQuery(new URLSearchParams("topic=health&topic=ai")), clock, "topic");
  const count = (value: string) => offered.find((option) => option.value === value)!.count;
  // In the domain: what the chosen technology leaves. In technology: what the chosen domain leaves.
  expect([count("health"), count("energy"), count("ai"), count("cloud"), count("-")]).toEqual([1, 0, 1, 0, 1]);
});

test("topic options say their group, in the order of the groups", () => {
  const offered = facetOptions(mixed, parseQuery(new URLSearchParams("topic=nonsense")), clock, "topic");
  const groups = offered.map(({ group }) => group);
  expect([...new Set(groups)]).toEqual(["Technology", "Domain", "Business", undefined]);
  expect(offered.filter(({ group }) => !group).map(({ value }) => value)).toEqual(["nonsense", "-"]);
});

test.each(["topic=health&topic=ai", "topic=health&topic=energy&topic=ai", "topic=health&topic=ai&topic=-", "topic=ai&topic=nonsense&topic=other"])(
  "says how many a removal would give: %s",
  (search) => {
    const query = parseQuery(new URLSearchParams(search));
    const offered = removals(mixed, query, clock);
    expect(offered.map(({ count }) => count)).toEqual(offered.map(({ next }) => listOf(mixed, { ...query, ...next }, clock).length));
  },
);

test("picks in an address are checked", () => {
  const search = "pick=../x&pick=<svg>&pick=gone&pick=a&pick=a";
  expect(parseQuery(new URLSearchParams(search)).pick).toEqual(["gone", "a"]);
  expect(found(search, [event("here")])).toEqual([]);
});

test("the view sets the other filters aside", () => {
  const query = parseQuery(new URLSearchParams("pick=nis&pick=tokyo&country=DE"));
  expect(listOf(events, query, clock).map(({ id }) => id)).toEqual(["tokyo", "nis"]);
  const whole = { ...query, pick: [] };
  for (const facet of menuFacets) {
    expect(facetOptions(events, query, clock, facet)).toEqual(facetOptions(events, whole, clock, facet));
  }
  expect(placeOptions(events, query, clock)).toEqual(placeOptions(events, whole, clock));
  expect(chosenFilters(query)).toEqual([{ of: "pick", value: "", label: "AI picks", next: { pick: [] } }]);
});

test("two ids of one event list it once", () => {
  const list = [event("a", { alsoIds: ["b"] }), event("c")];
  expect(found("pick=a&pick=b", list)).toEqual(["a"]);
});

test("picks pass hidden topics and the past switch", () => {
  const picks = "pick=cooking&pick=gone&pick=nis";
  expect(found(picks)).toEqual(["gone", "nis", "cooking"]);
  expect(found(`${picks}&dir=desc`)).toEqual(["cooking", "nis", "gone"]);
  expect(found(`${picks}&sort=title`)).toEqual(["cooking", "gone", "nis"]);
  expect(found(`${picks}&sort=title&dir=desc`)).toEqual(["nis", "gone", "cooking"]);
});

test("the saved events are listed, to come and over, whatever the filters say", () => {
  const saved = new Set(["gone", "ai", "lost"]);
  const query = parseQuery(new URLSearchParams("saved=1&text=zzz"));
  expect(listOf(events, query, clock, saved).map(({ id }) => id)).toEqual(["gone", "ai"]);
  expect(listOf(events, query, clock)).toEqual([]);
  expect(chosenFilters(query).map(({ label }) => label)).toEqual(["My list"]);
  expect(removals(events, query, clock, saved).map(({ count }) => count)).toEqual([0]);
});
