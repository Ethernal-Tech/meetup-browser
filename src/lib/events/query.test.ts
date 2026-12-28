import { expect, test } from "vitest";
import { changedQuery, clearedQuery, dateProblem, defaultQuery, parseQuery, toSearch, viewsLeft, type Query } from "./query";

const parse = (search: string) => parseQuery(new URLSearchParams(search));

test("an empty address is the first page of everything to come, the soonest first", () => {
  expect(parse("")).toEqual(defaultQuery);
  expect(toSearch(defaultQuery)).toBe("");
});

test("every filter stands in the address and is read back", () => {
  const search =
    "?kind=meetup&text=rust&topic=ai&topic=cloud&format=online&country=RS&city=Ni%C5%A1&language=en" +
    "&price=free&organizer=A+%26+B&provider=-&source=owasp&where=europe&from=2027-01-01&to=2027-02-01" +
    "&where=online&past=1&sort=title&dir=desc&page=3&size=100";
  const query = parse(search);
  expect(query.selected).toEqual({
    topic: ["ai", "cloud"],
    format: ["online"],
    country: ["RS"],
    city: ["Niš"],
    language: ["en"],
    price: ["free"],
    organizer: ["A & B"],
    provider: ["-"],
    source: ["owasp"],
  });
  expect(parse(toSearch(query))).toEqual(query);
});

test("what is wrong in an address is left out", () => {
  const range = parse("where=moon&sort=organizer&from=2027-05-02&to=2027-05-01");
  expect([range.where, range.sort, dateProblem(range, "2026-12-25")]).toEqual([[], "date", "to-before-from"]);
  const query = parse("kind=party&where=mars&when=year&from=2027-13-01&to=soon&sort=x&dir=up&page=-1&size=7&past=no");
  expect(query).toEqual(defaultQuery);
});

test("a long or endless address is cut", () => {
  const many = Array.from({ length: 300 }, (_, i) => `city=c${i}`).join("&");
  const query = parse(`${many}&text=${"a".repeat(500)}`);
  expect(query.selected.city).toHaveLength(100);
  expect(query.text).toHaveLength(100);
});

test("past events are the latest first, unless the address says else", () => {
  expect(parse("past=1").descending).toBe(true);
  expect(toSearch(parse("past=1"))).toBe("?past=1");
  expect(toSearch(parse("past=1&dir=asc"))).toBe("?past=1&dir=asc");
});

test("the past has no coming days, and more can be sorted than has a column", () => {
  expect(parse("past=1&when=week").when).toBeNull();
  expect(parse("sort=language").sort).toBe("language");
  expect(parse("sort=provider").sort).toBe("date");
});

test("a range of days takes the place of a quick period", () => {
  expect(parse("when=week").when).toBe("week");
  expect(parse("when=week&from=2027-01-01").when).toBeNull();
});

test("old addresses still filter", () => {
  const query = parse("city=Ni%C5%A1&organizer=X&sort=organizer&dir=desc");
  expect(query.selected).toEqual({ city: ["Niš"], organizer: ["X"] });
  expect([query.sort, query.descending]).toEqual(["date", false]);
  expect(toSearch(query)).toBe("?city=Ni%C5%A1&organizer=X");
  expect(parse("where=online&country=DE")).toMatchObject({ where: ["online"], selected: { country: ["DE"] } });
});

test("several places stand in the address, each once", () => {
  const query = parse("where=europe&where=online&where=europe&where=mars");
  expect(query.where).toEqual(["online", "europe"]);
  expect(toSearch(query)).toBe("?where=online&where=europe");
});

test("a range the wrong way round, and one that is over", () => {
  const today = "2026-12-25";
  expect(dateProblem(parse("where=moon&from=2027-05-02&to=2027-05-01"), today)).toBe("to-before-from");
  expect(dateProblem(parse("to=2026-12-24"), today)).toBe("past-dates");
  expect(dateProblem(parse("to=2026-12-25"), today)).toBeNull();
  expect(dateProblem(parse("past=1&to=2026-01-01"), today)).toBeNull();
});

test("clearing keeps the order", () => {
  const before = parse("topic=ai&where=europe&text=x&sort=title&dir=desc&size=50&page=2");
  expect(clearedQuery(before)).toEqual({ ...defaultQuery, sort: "title", descending: true, size: 50 });
  expect(clearedQuery(parse("past=1"))).toEqual(defaultQuery);
});

test("picks are bounded and round trip", () => {
  const longest = "a".repeat(60);
  const many = Array.from({ length: 31 }, (_, i) => `p-${i}`);
  const given = [longest, "b".repeat(61), "Rust-Evening", "a\nb", "ab\n", ...many.flatMap((id) => [id, id])];
  const query = parseQuery(new URLSearchParams(given.map((id) => ["pick", id])));
  expect(query.pick).toEqual([longest, ...many.slice(0, 29)]);
  expect(parse(toSearch(query)).pick).toEqual(query.pick);
});

test("only a filter leaves the views", () => {
  const filters: Partial<Query>[] = [
    { kind: null },
    { text: "" },
    { selected: {} },
    { where: [] },
    { when: null },
    { from: null },
    { to: null },
    { past: false },
  ];
  for (const next of filters) expect(viewsLeft(next)).toEqual({ ...next, pick: [], saved: false });
  for (const next of [{ sort: "title" }, { descending: true }, { page: 2 }, { size: 50 }] as Partial<Query>[]) {
    expect(viewsLeft(next)).toEqual(next);
  }
  expect(viewsLeft({ kind: "meetup", pick: ["a"] })).toEqual({ kind: "meetup", pick: ["a"], saved: false });
  expect(clearedQuery({ ...defaultQuery, pick: ["a"] }).pick).toEqual([]);
});

test("a panel opens over picked events and keeps them", () => {
  const picked = parse("pick=owasp-0123456789ab&page=2");
  const opened = changedQuery(picked, viewsLeft({ open: "owasp-0123456789ab" }));
  expect(opened).toMatchObject({ open: "owasp-0123456789ab", page: 2, pick: ["owasp-0123456789ab"] });
  expect(toSearch(opened)).toBe("?page=2&pick=owasp-0123456789ab&event=owasp-0123456789ab");
  expect(changedQuery(opened, viewsLeft({ text: "x" }))).toMatchObject({ open: null, pick: [], page: 1 });
});

test("reads only an id from the address", () => {
  const id = "dev-events-0123456789ab";
  expect(parse(`event=${id}`).open).toBe(id);
  expect(toSearch(parse(`event=${id}`))).toBe(`?event=${id}`);
  const odd = [
    "",
    "<img src=x>",
    "0123456789ab",
    "-0123456789ab",
    "owasp-0123456789a",
    "owasp-0123456789AB",
    "owasp-0123456789ab\n",
    'owasp-0123456789ab"]',
    `${"a".repeat(80)}-0123456789ab`,
  ];
  for (const value of odd) expect(parse(`event=${encodeURIComponent(value)}`).open).toBeNull();
});

test("a change closes the panel, and opening one keeps the page", () => {
  const open = parse("page=3&event=owasp-0123456789ab");
  expect(changedQuery(open, { text: "x" })).toMatchObject({ open: null, page: 1 });
  expect(changedQuery(open, { page: 2 })).toMatchObject({ open: null, page: 2 });
  expect(changedQuery(open, { open: null })).toMatchObject({ open: null, page: 3 });
  expect(changedQuery(parse("page=3"), { open: "owasp-0123456789ab" })).toMatchObject({ open: "owasp-0123456789ab", page: 3 });
});

test("the saved events are a view, and each view leaves the other", () => {
  expect(parse("saved=1").saved).toBe(true);
  expect(parse("saved=yes").saved).toBe(false);
  expect(toSearch(parse("saved=1&sort=title"))).toBe("?sort=title&saved=1");
  expect(parse("saved=1&pick=a")).toMatchObject({ saved: false, pick: ["a"] });
  expect(viewsLeft({ saved: true })).toEqual({ saved: true, pick: [] });
  expect(viewsLeft({ pick: ["a"] })).toEqual({ pick: ["a"], saved: false });
  expect(viewsLeft({ saved: false })).toEqual({ saved: false });
  expect(clearedQuery({ ...defaultQuery, saved: true }).saved).toBe(false);
});
