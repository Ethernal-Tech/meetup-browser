import { expect, test } from "vitest";
import { allowedByRobots } from "./robots";

const agent = "event-list-reader/1.0";
const allowed = (file: string, path: string) => allowedByRobots(file, path, agent);

test("obeys robots.txt", () => {
  // Our group wins over that of everyone, wherever it stands and however it is written.
  const two = "User-agent: *\nDisallow: /\n\nUser-Agent: Event-List-Reader\nDisallow: /private\n";
  expect(allowed(two, "/talks")).toBe(true);
  expect(allowed(two, "/private/1")).toBe(false);
  expect(allowedByRobots(two, "/talks", "another-bot")).toBe(false);
  // Several groups of one name are one, and one group may have several names.
  const split = "user-agent: a\nuser-agent: event-list-reader\ndisallow: /a\n\nuser-agent: b\ndisallow: /b\n\nuser-agent: event-list-reader\ndisallow: /c";
  expect(["/a", "/b", "/c"].map((path) => allowed(split, path))).toEqual([false, true, false]);
  for (const names of ["event-list-reader\nuser-agent: b", "*\nuser-agent: b"]) {
    expect(allowed(`user-agent: ${names}\ndisallow: /x`, "/x"), names).toBe(false);
  }
  // Lines that are no rules do not end a group.
  const other = "User-agent: *\r\nCrawl-delay: 5\r\n# a comment\r\n\r\nSitemap: https://a.dev/s.xml\r\nDisallow: /x # why\r\n";
  expect(allowed(other, "/x")).toBe(false);
  expect(allowed("User-agent: *\rDisallow: /x\r", "/x")).toBe(false);
  expect(allowed("\uFEFFUser-agent: *\nDisallow: /x", "/x")).toBe(false);

  // Allow inside a Disallow: the longest rule wins, Allow on a tie.
  const inside = "User-agent: *\nDisallow: /events\nAllow: /events/open\nDisallow: /tie\nAllow: /tie\nAllow: /doc\nDisallow: /doc/draft";
  expect(allowed(inside, "/events/closed")).toBe(false);
  expect(allowed(inside, "/events/open/1")).toBe(true);
  expect(allowed(inside, "/tie")).toBe(true);
  expect(allowed(inside, "/doc/draft")).toBe(false);

  // "*" is any text, "$" is the end, and the query is part of the path.
  const stars = "User-agent: *\nDisallow: /*.pdf$\nDisallow: /a*/b\nDisallow: /search?*q=\nDisallow: /only$";
  expect(allowed(stars, "/x/y.pdf")).toBe(false);
  expect(allowed(stars, "/x/y.pdf?page=1")).toBe(true);
  expect(allowed(stars, "/x.pdf/y.pdf")).toBe(false);
  expect(allowed(stars, "/a-long/way/b/c")).toBe(false);
  expect(allowed(stars, "/b/a")).toBe(true);
  expect(allowed(stars, "/search?lang=en&q=x")).toBe(false);
  expect(allowed(stars, "/search")).toBe(true);
  expect(allowed(stars, "/only")).toBe(false);
  expect(allowed(stars, "/only/more")).toBe(true);
  // The last part must not share its text with the one before.
  expect(allowed("User-agent: *\nDisallow: /ab*ba$", "/aba")).toBe(true);
  expect(allowed("User-agent: *\nDisallow: /ab*ba$", "/abba")).toBe(false);

  // Nothing is forbidden where nothing is said.
  for (const file of ["", "<!doctype html><p>no such page</p>", "Disallow: /", "User-agent: *\nDisallow:", "User-agent: other\nDisallow: /"]) {
    expect(allowed(file, "/x"), file).toBe(true);
  }
});

test("takes an encoded path for the plain one", () => {
  // Else an address could be written so that a rule does not see it.
  const file = "User-agent: *\nDisallow: /private\nDisallow: /događaji\nDisallow: /a%2fb\nDisallow: /my page";
  for (const path of ["/%70rivate", "/pri%76ate/1", "/doga%C4%91aji", "/doga%c4%91aji", "/događaji", "/a%2Fb", "/my%20page"]) {
    expect(allowed(file, path), path).toBe(false);
  }
  // An encoded slash is not a slash.
  expect(allowed(file, "/a/b")).toBe(true);
});

test("checks a hostile robots.txt at once", () => {
  const path = `/${"a".repeat(2000)}`;
  const many = `User-agent: *\n${`Disallow: /${"*a".repeat(20)}*b$\n`.repeat(20_000)}`;
  const one = `User-agent: *\nDisallow: /${"*a".repeat(500_000)}*b`;
  const stars = `User-agent: *\nDisallow: /${"*".repeat(1_000_000)}b`;
  const short = `User-agent: *\n${"Disallow: *b\n".repeat(80_000)}`;
  const groups = "User-agent: *\n".repeat(70_000) + "Disallow: /b";
  for (const file of [many, one, stars, short, groups]) {
    expect(file.length).toBeGreaterThan(900_000);
    const started = performance.now();
    expect(allowed(file, path)).toBe(true);
    expect(performance.now() - started).toBeLessThan(1000);
  }
});
