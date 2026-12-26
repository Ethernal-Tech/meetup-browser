// The pages are cut from what the agencies served on 25 December 2026.
import { describe, expect, test } from "vitest";
import { feedItems, readEuAgencies } from "./eu-agencies";

const term = (name: string, value: string) =>
  `<dt class="ecl-description-list__term">${name}</dt><dd class="ecl-description-list__definition">${value}</dd>`;
const where = (venue: string, address: string) =>
  `<div><div>${venue}</div><div><span translate="no"> ${address} </span></div></div>`;
const eventPage = (intro: string, when: string | null, place?: string) =>
  `<main><p>${intro}</p><h2 class="ecl-u-type-heading-2">Practical information</h2>` +
  `<dl class="ecl-description-list__content">${when === null ? "" : term("When", when)}` +
  `${place === undefined ? "" : term("Where", place)}${term("Languages", "English")}</dl></main>`;
const bannerPage = (line: string) =>
  `<div><p class="ecl-banner__description" id="x"><span class="ecl-banner__description-text">EPAH Annual Conference<br><span>${line}</span></span></p></div>`;

const item = (link: string, page: string, title = "An event") => ({
  title,
  link,
  // Plain text already, as the feed is read.
  summary: "Two days of exchange.",
  page,
});
const eic = "https://eic.ec.europa.eu/events/houston_en";

test("reads the day and place of each agency", () => {
  const { events, problems } = readEuAgencies([
    item(
      "https://cinea.ec.europa.eu/news-events/events/waterborne_en",
      eventPage(
        "Join us.",
        "Tuesday 16 March 2027, 09:00 - Wednesday 17 March 2027, 18:00 (CET)",
        where("The EGG", "Rue Bara 175, 1070 Brussels, Belgium"),
      ),
      "Waterborne Days 2027",
    ),
    item(
      eic,
      eventPage(
        "An on-site mission week in Houston from 7 to 12 March 2027 during CERAWeek.",
        "Sunday 7 March 2027, 21:00 - Friday 12 March 2027, 19:00 (CST)",
        where("Houston", "Houston, TX, United States"),
      ),
      "EIC Global Business Expansion Programme Houston",
    ),
    item(
      "https://energy-poverty.ec.europa.eu/epah-annual-conference-27",
      bannerPage("22 February 2027 – 24 February 2027 | Vilnius, Lithuania"),
      "Affordable Housing and Energy Poverty Forum 2027",
    ),
    item(
      "https://www.clean-hydrogen.europa.eu/media/events/info-day_en",
      eventPage("Info.", "Friday 29 January 2027, 08:30 - 14:30 (CET)"),
      "Info Day 2027",
    ),
  ]);
  expect(problems).toEqual([]);
  expect(events).toEqual([
    expect.objectContaining({
      sourceId: "eu-agencies",
      kind: "conference",
      title: "Waterborne Days 2027",
      description: "Two days of exchange.",
      startsAt: "2027-03-16",
      endsAt: "2027-03-17",
      city: "Brussels",
      country: "BE",
      format: "in-person",
      topics: null,
      url: "https://cinea.ec.europa.eu/news-events/events/waterborne_en",
    }),
    expect.objectContaining({ startsAt: "2027-03-07", endsAt: "2027-03-12", city: "Houston", country: "US" }),
    expect.objectContaining({ startsAt: "2027-02-22", endsAt: "2027-02-24", city: "Vilnius", country: "LT" }),
    expect.objectContaining({ startsAt: "2027-01-29", endsAt: null, city: null, country: null, format: "unknown" }),
  ]);
});

test.each([
  ["Fira Gran Via", "Av. Joan Carles I, 64, 08908 Barcelona Barcelona, Spain", "Barcelona", "ES"],
  ["La Nuvola", "Viale Asia 40/44, 00144 Rome RM, Italy", "Rome", "IT"],
  ["Anhembi", "Av. Olavo Fontoura, 1209, São Paulo-SP, 02012-021, Brazil", "São Paulo", "BR"],
  ["LVCC", "3150 Paradise Road, Las Vegas, NV 89109, United States", "Las Vegas", "US"],
  ["Tokyo", "Tokyo, Japan", "Tokyo", "JP"],
])("takes the city out of an address: %s", (venue, address, city, country) => {
  const page = eventPage("", "Monday 1 March 2027, 09:00 - 18:00 (CET)", where(venue, address));
  expect(readEuAgencies([item(eic, page)]).events[0]).toMatchObject({ city, country, format: "in-person" });
});

test("an event that is online only", () => {
  const page = eventPage("", "Thursday 14 January 2027, 10:00 - 12:30 (CET)", where("", "Online only"));
  expect(readEuAgencies([item(eic, page)]).events[0]).toMatchObject({
    format: "online",
    city: null,
    country: null,
  });
});

test.each([
  ["only the day of publication", eventPage("Published 18 December 2026.", null)],
  ["only a deadline in the text", eventPage("Apply by 5 February 2027.", null)],
  ["a range in another form", eventPage("", "22–24 February 2027")],
  ["no such day", eventPage("", "30 February 2027")],
  ["no element at all", "<p>See you from 7 to 12 March 2027.</p>"],
  ["a very long value", eventPage("", "1 March 2027 " + " - ".repeat(50_000))],
])("no sure day, no event: %s", (_, page) => {
  const { events, problems } = readEuAgencies([item(eic, page)]);
  expect(events).toEqual([]);
  expect(problems).toHaveLength(1);
});

test("says which text gave no sure day", () => {
  const { problems } = readEuAgencies([item(eic, eventPage("", "22–24 February 2027"))]);
  expect(problems).toEqual(['"An event": no sure day: "22–24 February 2027"']);
});

test.each([
  ["Where", eic, eventPage("", "1 March 2027", where("", `${"a ".repeat(500_000)}, Spain`))],
  [
    "the header line",
    "https://energy-poverty.ec.europa.eu/x",
    bannerPage(`1 March 2027 | ${"a ".repeat(500_000)}, Spain`),
  ],
])("a very long address in %s is read quickly", (_, link, page) => {
  const began = Date.now();
  readEuAgencies([item(link, page)]);
  expect(Date.now() - began).toBeLessThan(2_000);
});

test("takes a header line only from the site that has one", () => {
  const page = bannerPage("22 February 2027 – 24 February 2027 | Vilnius, Lithuania");
  expect(readEuAgencies([item(eic, page)]).events).toEqual([]);
});

test("a hostile page is read quickly", () => {
  const began = Date.now();
  for (const page of ["<".repeat(1_000_000), "Practical information>When</dt><dd".repeat(30_000)]) {
    expect(readEuAgencies([item(eic, page)]).events).toEqual([]);
  }
  expect(Date.now() - began).toBeLessThan(2_000);
});

describe("the feed", () => {
  const rss = (items: string) => `<rss><channel><title>Events</title>${items}</channel></rss>`;

  test("names each event, its page and its summary", () => {
    expect(
      feedItems(
        rss(
          `<item>\n <title>Days of R&amp;D </title>\n <link>https://cinea.ec.europa.eu/a_en?x=1&amp;y=2</link>\n <description>&lt;p&gt;Join us.&lt;/p&gt; </description>\n <pubDate>Fri, 18 Dec 2026 15:46:11 +0100</pubDate></item><item><title>B</title></item>`,
        ),
      ),
    ).toEqual([
      { title: "Days of R&D", link: "https://cinea.ec.europa.eu/a_en?x=1&y=2", summary: "Join us." },
      { title: "B", link: "", summary: "" },
    ]);
  });

  test("is read no further than is needed to know that it is long", () => {
    expect(feedItems(rss("<item><title>A</title></item>".repeat(5_000)), 31)).toHaveLength(31);
  });

  test("that is no feed gives nothing, at once", () => {
    const began = Date.now();
    expect(feedItems("<html>")).toEqual([]);
    expect(feedItems("<item>".repeat(100_000))).toEqual([]);
    expect(Date.now() - began).toBeLessThan(1_000);
  });
});
