import { expect, test } from "vitest";
import { defaultQuery, parseQuery, toSearch } from "./query";

const parse = (search: string) => parseQuery(new URLSearchParams(search));

test("an empty address is the first page of everything to come, the soonest first", () => {
  expect(parse("")).toEqual(defaultQuery);
  expect(toSearch(defaultQuery)).toBe("");
});

test("every filter stands in the address and is read back", () => {
  const search =
    "?kind=meetup&text=rust&topic=ai&topic=cloud&format=online&country=RS&city=Ni%C5%A1&language=en" +
    "&price=free&organizer=A+%26+B&provider=-&source=owasp&where=europe&from=2027-01-01&to=2027-02-01" +
    "&past=1&sort=title&dir=desc&page=3&size=100";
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
  expect(parse("sort=provider").sort).toBe("provider");
});

test("a range of days takes the place of a quick period", () => {
  expect(parse("when=week").when).toBe("week");
  expect(parse("when=week&from=2027-01-01").when).toBeNull();
});
