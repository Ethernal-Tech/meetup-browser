import { expect, test, vi } from "vitest";
import { newEvent } from "../src/lib/events/new-event";
import type { EventDraft, MergedEvent } from "../src/lib/events/types";
import { detailOf, factsOf, readDetails, type PageFacts, type Pages } from "./details";
import { Refused, type PublicGet } from "./public-get";

const day = 86_400_000;
const at = Date.UTC(2026, 11, 26);

function event(title: string, url = `https://${title}.example/`, more: Partial<EventDraft> = {}): MergedEvent {
  const made = newEvent({
    key: `${title} ${url} ${more.startsAt ?? ""}`,
    sourceId: "confs-tech",
    kind: "conference",
    title,
    startsAt: "2027-03-05",
    url,
    ...more,
  });
  if (!made.ok) throw new Error(made.problems.join());
  return { ...made.event, alsoIn: [] };
}

const alone = { address: false, day: false };
const meta = (content: string, key = `property="og:description"`) => `<meta ${key} content="${content}">`;
const script = (data: unknown, attributes = `type="application/ld+json"`) =>
  `<script ${attributes}>${typeof data === "string" ? data : JSON.stringify(data)}</script>`;
const data = (more: object = {}) => ({
  "@context": "https://schema.org",
  "@type": "Event",
  startDate: "2027-03-05T09:00:00+01:00",
  ...more,
});
const html = (head = "", body = "") => `<!DOCTYPE html><html><head>${head}</head><body>${body}</body></html>`;
const eur = (price: unknown) => ({ "@type": "Offer", price, priceCurrency: "EUR" });
const of = (page: string, listed = event("devcon")) => detailOf(listed, factsOf(page), alone);
const priceOf = (offers: unknown) => of(script(data({ offers })))?.price;

const answer = (page: string | Buffer, url: string, type = "text/html; charset=utf-8") => ({
  url,
  type,
  body: Buffer.from(page),
});
/** Every page answers with the same, at its own address. */
const serves = (page: string | Buffer, type?: string) => vi.fn<PublicGet>(async (address) => answer(page, address, type));
const read = (events: MergedEvent[], get: PublicGet, before: Pages = {}, time = at) =>
  readDetails(events, before, get, () => time);
const only = (facts: Partial<PageFacts>): PageFacts => ({ head: null, events: [], ...facts });

test("takes the description and the price of the event", () => {
  const page = html(meta("All about the site") + script(data({ description: "Two days of talks.", offers: eur("99") })));
  expect(of(page)).toEqual({
    description: "Two days of talks.",
    price: { kind: "paid", amount: 99, currency: "EUR" },
  });
});

test("reads the forms that pages use", async () => {
  const head = (page: string) => factsOf(page).head;
  expect(head(`<meta content="Before the name" property="og:description">`)).toBe("Before the name");
  expect(head(`<meta name='description' content='Single quotes'>`)).toBe("Single quotes");
  expect(head(`<META NAME="Description" CONTENT="Capital letters">`)).toBe("Capital letters");
  expect(head(`<meta property=description content=bare />`)).toBe("bare");
  expect(head(`<meta name="og:description" content="1 &gt; 0 &amp; a &#8212; b">`)).toBe("1 > 0 & a — b");
  // A ">" inside a value does not end the tag.
  expect(head(`<meta content="Ideas -> products" property="og:description">`)).toBe("Ideas -> products");
  expect(head(meta("Plain", `name="description"`) + meta("Of previews"))).toBe("Of previews");
  expect(head(meta("", `property="og:description"`) + meta("Plain", `name="description"`))).toBe("Plain");
  expect(head(`<meta name="keywords" content="a, b">`)).toBeNull();

  const found = (page: string) => factsOf(page).events;
  const one = { day: "2027-03-05", description: "Talks", offers: null, aggregate: false };
  const talks = data({ description: "<p>Talks</p>" });
  for (const page of [
    script({ ...talks, "@type": ["Thing", "BusinessEvent"] }),
    script({ ...talks, "@type": "https://schema.org/Event" }),
    script({ "@context": "https://schema.org", "@graph": [{ "@type": "WebPage" }, talks] }),
    script([[talks]]),
    script(talks, `id="a" data-x type='application/ld+json' nonce="b"`),
    // Some sites write the "+" of the type as an entity.
    script(talks, `type="application/ld&#x2B;json"`),
    script(talks, `TYPE="Application/LD+JSON; charset=utf-8"`),
    `<SCRIPT type="application/ld+json">${JSON.stringify(talks)}</SCRIPT >`,
    // Twice the same, as some sites write it.
    script(talks) + script(talks),
  ]) {
    expect(found(page), page).toEqual([one]);
  }
  expect(found(script({ ...talks, "@type": "Organization" }))).toEqual([]);
  expect(found(script("{not json") + script(talks))).toEqual([one]);

  const offers = [eur("10"), { "@type": "AggregateOffer", lowPrice: 20, highPrice: "30.50", priceCurrency: "USD" }];
  expect(found(script(data({ offers })))[0]).toMatchObject({
    offers: [
      { price: 10, currency: "EUR" },
      { price: 20, currency: "USD" },
      { price: 30.5, currency: "USD" },
    ],
    aggregate: true,
  });

  // The charset of the header, else of the page, else UTF-8. Latin-1 stands for Windows-1252.
  const latin = (more: string) => Buffer.from(`${more}<meta name="description" content="Caf\xe9 \x93talks\x94">`, "latin1");
  const listed = [event("devcon")];
  const described = async (body: Buffer, type: string) =>
    (await read(listed, serves(body, type))).details[listed[0]!.id]?.description;
  const meant = "Café “talks”";
  expect(await described(latin(""), "text/html; charset=ISO-8859-1")).toBe(meant);
  expect(await described(latin(`<meta charset="windows-1252">`), "text/html")).toBe(meant);
  expect(
    await described(latin(`<meta http-equiv="Content-Type" content="text/html; charset=latin1">`), "text/html"),
  ).toBe(meant);
  expect(await described(Buffer.from(meta("Café")), "application/xhtml+xml")).toBe("Café");
  expect(await described(Buffer.from(meta("Café")), "text/html; charset=nonsense")).toBe("Café");
  // Else the page could not say anything at all.
  expect(await described(Buffer.from(`<meta charset="utf-16">${meta("Café")}`), "text/html")).toBe("Café");
  expect(await described(Buffer.from(meta("Not a page")), "application/json")).toBeUndefined();
  expect(await described(Buffer.from(meta("Not said")), "")).toBeUndefined();
});

test("shows no price that is not clear", () => {
  const none = [
    [eur(0), eur(200)],
    eur(""),
    eur(null),
    eur("1.299"),
    eur("1,299"),
    eur("TBA"),
    eur("10-20"),
    eur("1e3"),
    eur(-1),
    eur(true),
    eur(["5"]),
    [eur(5), { "@type": "Offer", url: "https://example.com/tickets" }],
    [eur(5), "free"],
    [],
    "0",
    // An aggregate with only one of its prices, unless that one is above 0.
    { "@type": "AggregateOffer", lowPrice: 0 },
    { "@type": "AggregateOffer", offerCount: 3 },
    { "@type": "AggregateOffer", lowPrice: 50, highPrice: "TBA" },
    { "@type": "AggregateOffer", lowPrice: 0, highPrice: 100 },
    // Never free.
    { "@type": "AggregateOffer", lowPrice: 0, highPrice: 0 },
  ];
  for (const offers of none) expect(priceOf(offers), JSON.stringify(offers)).toBeUndefined();
  // JSON reads a long number as infinity.
  expect(of(script(`{"@type":"Event","startDate":"2027-03-05","offers":{"price":1e999}}`))).toBeNull();

  expect(priceOf({ price: 99 })).toEqual({ kind: "paid" });
  expect(priceOf({ price: 99, priceCurrency: "eur" })).toEqual({ kind: "paid" });
  expect(priceOf({ price: 99, priceCurrency: "€" })).toEqual({ kind: "paid" });
  expect(priceOf([eur(99), { price: 99 }])).toEqual({ kind: "paid" });
  expect(priceOf([eur(99), { price: 99, priceCurrency: "USD" }])).toEqual({ kind: "paid" });
  expect(priceOf([eur(99), eur(199)])).toEqual({ kind: "paid" });
  expect(priceOf({ "@type": "AggregateOffer", lowPrice: 50, priceCurrency: "EUR" })).toEqual({ kind: "paid" });
  expect(priceOf({ "@type": "AggregateOffer", highPrice: 50, priceCurrency: "EUR" })).toEqual({ kind: "paid" });
  expect(priceOf({ lowPrice: 50, highPrice: 50, priceCurrency: "EUR" })).toEqual({ kind: "paid" });
  expect(priceOf([eur(" 99.00 "), eur(99)])).toEqual({ kind: "paid", amount: 99, currency: "EUR" });
  expect(priceOf([eur(0), { price: "0.00" }])).toEqual({ kind: "free" });
});

test("takes nothing that may be of another event", async () => {
  const told = data({ description: "Of one event", offers: eur(5) });
  // Last year's edition.
  expect(of(script({ ...told, startDate: "2026-03-05" }))).toBeNull();
  // Two objects of the day on one page.
  expect(of(script([told, { ...told, description: "Of another" }]))).toBeNull();
  // Also when the second of them comes after more objects than are kept.
  const many = Array.from({ length: 30 }, (_, i) =>
    data({ startDate: `2027-04-${String(i + 1).padStart(2, "0")}`, description: `Number ${i}` }),
  );
  expect(factsOf(script([told, ...many])).events).toHaveLength(20);
  expect(of(script([told, ...many, { ...told, description: "Late" }]))).toBeNull();

  // Written where a browser does not see it.
  const hidden = meta("Old") + script(told);
  expect(of(`<!-- ${hidden} -->`)).toBeNull();
  expect(of(`<script>const page = '${meta("Old")}';</script><style>${meta("Old")}</style>`)).toBeNull();
  expect(of(`<textarea>${hidden.replaceAll("</script>", "")}</textarea><template>${meta("Old")}</template>`)).toBeNull();

  // Two events of one day on one address.
  const page = html(meta("Of the site") + script(told));
  const two = [event("devcon", "https://a.example/x"), event("qcon", "https://a.example/x")];
  expect((await read(two, serves(page))).details).toEqual({});

  // One address can be written in more than one way.
  for (const other of [
    "https://a.example/x#schedule",
    "https://www.a.example/x/",
    "https://a.example/x?utm_source=list",
  ]) {
    const listed = [event("devcon", "https://a.example/x"), event("qcon", other, { startsAt: "2027-04-01" })];
    const { details } = await read(listed, serves(html(meta("Of the site"))));
    expect(details, other).toEqual({});
  }
  // Or lead to one page.
  const moved = vi.fn<PublicGet>(async () => answer(html(meta("Of the site")), "https://a.example/events"));
  const two2 = [event("devcon"), event("qcon", undefined, { startsAt: "2027-04-01" })];
  expect((await read(two2, moved)).details).toEqual({});
  // The same event on two days may have the description of its page.
  const series = [event("devcon"), event("devcon", undefined, { startsAt: "2027-04-01" })];
  expect(Object.values((await read(series, serves(html(meta("Of the series"))))).details)).toHaveLength(2);
});

test("reads a hostile page at once, as text", () => {
  const long = (part: string) => part.repeat(Math.ceil(2_000_000 / part.length));
  const json = `<script type="application/ld+json">`;
  const pages = [
    long("<script"),
    long("<script "),
    long("<script>"),
    long("<meta "),
    long(`<meta content="`),
    long("<a b="),
    long("<a ="),
    long("<"),
    long("</"),
    long("<!"),
    long("<!--"),
    long("<meta content='x' "),
    long("</scripx>"),
    json + long("</scripx>"),
    long(json),
    json + "[".repeat(10_000) + "]".repeat(10_000) + "</script>",
    json + `{"@graph":`.repeat(10_000) + "1" + "}".repeat(10_000) + "</script>",
    script(data({ description: long("<") })),
    script(data({ description: long("&#1") })),
    meta(long("&a")),
    meta(long("<a ")),
    script(data({ offers: Array.from({ length: 50_000 }, (_, i) => ({ price: i })) })),
    script(Array.from({ length: 20_000 }, (_, i) => data({ description: String(i) }))),
  ];
  for (const page of pages) {
    const started = performance.now();
    factsOf(page);
    expect(performance.now() - started, page.slice(0, 40)).toBeLessThan(1000);
  }

  const image = "img src=x onerror=alert(1)";
  for (const written of [
    `<${image}>Come`,
    `&lt;${image}&gt;Come`,
    `&#60;${image}>Come`,
    `<<b>${image}>Come`,
    `<<<b>x>${image}>Come`,
    `&lt;&lt;${image} Come`,
    `&lt;\u200b${image}&gt;Come`,
    `&lt;\u0000${image}&gt;Come`,
    `<\u202e${image}>\u2066Come\u200b`,
    `&lt;/script&gt;&lt;!-- Come`,
  ]) {
    for (const page of [meta(written), script(data({ description: written }))]) {
      const { head, events } = factsOf(page);
      const text = head ?? events[0]?.description ?? "";
      expect(text, written).toContain("Come");
      expect(text, written).not.toMatch(/<[a-z!/?]|\p{Cc}|\p{Cf}/iu);
    }
  }
  expect(factsOf(meta("\u200b\u200b")).head).toBeNull();
  expect(factsOf(meta("a".repeat(5_000))).head!.length).toBeLessThanOrEqual(300);
  expect(factsOf(script(data({ description: { "@value": "x" } }))).events[0]?.description).toBeNull();
});

test("reads each page when it is due", async () => {
  const page = (facts: PageFacts | null, url: string | null, age: number) => ({
    url,
    facts,
    at: at - age,
    listed: at - age,
  });
  const known = event("known");
  const failed = event("failed");
  const stale = event("stale");
  const again = event("again");
  const before: Pages = {
    [known.url]: page(only({ head: "Known" }), known.url, 29 * day),
    [failed.url]: page(null, null, day),
    [stale.url]: page(only({ head: "Stale" }), stale.url, 30 * day),
    [again.url]: page(null, null, 7 * day),
    "https://gone.example/": page(only({}), "https://gone.example/", 30 * day),
    "https://away.example/": page(only({}), "https://away.example/", 29 * day),
  };
  const unread = [
    ...Array.from({ length: 600 }, (_, i) => event(`meetup${i}`, `https://www.meetup.com/a/events/${i}/`)),
    // Its descriptions are never taken: see docs/sources.md.
    event("devevents", "https://dev.events/conferences/a-1"),
    event("plain", "http://plain.example/"),
  ];
  const fresh = Array.from({ length: 599 }, (_, i) => event(`e${i}`, `https://e${i % 40}.example/${i}`));
  const get = serves(html(meta("Read")));
  const { details, pages, problems } = await read(
    [known, failed, stale, again, ...unread, ...fresh],
    get,
    before,
  );

  const asked = get.mock.calls.map(([address]) => address);
  expect(asked).toHaveLength(600);
  expect(asked).toEqual(expect.arrayContaining([stale.url, again.url, fresh[0]!.url]));
  expect(asked).not.toContain(known.url);
  expect(asked).not.toContain(failed.url);
  expect(asked.filter((address) => /meetup|dev\.events|plain/.test(address))).toEqual([]);
  expect(problems).toEqual(["details: 1 pages wait for the next run"]);
  expect(details[known.id]).toEqual({ description: "Known" });
  expect(details[stale.id]).toEqual({ description: "Read" });
  expect(pages[stale.url]).toMatchObject({ at, listed: at });
  expect(pages[known.url]).toEqual({ ...before[known.url], listed: at });
  expect(pages[failed.url]).toEqual({ ...before[failed.url], listed: at });
  expect(Object.keys(pages).filter((address) => /meetup|dev\.events|plain|gone/.test(address))).toEqual([]);
  expect(pages["https://away.example/"]).toEqual(before["https://away.example/"]);
});

test("a page that cannot be read is one line for all, and only its message", async () => {
  const listed = [event("a"), event("b")];
  const get = vi.fn<PublicGet>(async () => {
    throw new Refused("no\n::add-mask::x", { cause: new Error("what the other side sent") });
  });
  const { details, pages, problems } = await read(listed, get);
  expect(details).toEqual({});
  expect(pages[listed[0]!.url]).toEqual({ url: null, facts: null, at, listed: at });
  expect(problems).toEqual([`details: 2 pages cannot be read, such as "no ::add-mask::x"`]);
  get.mockClear();
  await read(listed, get, pages, at + 6 * day);
  expect(get).not.toHaveBeenCalled();
  await read(listed, get, pages, at + 7 * day);
  expect(get).toHaveBeenCalledTimes(2);
});

test("takes nothing of a page that leads to a list", async () => {
  const listed = [event("devcon")];
  for (const led of ["https://dev.events/conferences/a-1", "https://www.dev.events./x", "https://lu.ma/x"]) {
    const get = vi.fn<PublicGet>(async () => answer(html(meta("Of a list")), led));
    const { details, pages } = await read(listed, get);
    expect(details, led).toEqual({});
    // Remembered as a failed page, so that it is not asked again every day.
    expect(pages[listed[0]!.url]).toEqual({ url: null, facts: null, at, listed: at });
  }
});

test("asks 8 hosts at a time, one page of each", async () => {
  const listed = Array.from({ length: 60 }, (_, i) => event(`e${i}`, `https://h${i % 12}.example/${i}`));
  const busy: string[] = [];
  let most = 0;
  const get = vi.fn<PublicGet>(async (address) => {
    const { host } = new URL(address);
    expect(busy).not.toContain(host);
    busy.push(host);
    most = Math.max(most, busy.length);
    await new Promise((done) => setTimeout(done, 1));
    busy.splice(busy.indexOf(host), 1);
    return answer(html(), address);
  });
  await read(listed, get);
  expect(get).toHaveBeenCalledTimes(60);
  expect(most).toBe(8);
});

test("keeps the description of the source", async () => {
  const listed = [event("devcon", undefined, { description: "As the source says" })];
  const page = html(meta("Of the site") + script(data({ description: "Of the page", offers: eur(5) })));
  const { details } = await read(listed, serves(page));
  expect(details).toEqual({ [listed[0]!.id]: { price: { kind: "paid", amount: 5, currency: "EUR" } } });
  expect((await read(listed, serves(html(meta("Of the site"))))).details).toEqual({});
});

test("trusts nothing of its cache", async () => {
  const [form, future, long, refused, led, money, junk] = [
    "form",
    "future",
    "long",
    "refused",
    "led",
    "money",
    "junk",
  ].map((name) => event(name));
  const meetup = event("meetup", "https://www.meetup.com/a/events/1/");
  const fine = (facts: object, url: string) => ({ url, facts, at, listed: at });
  const events = (offers: unknown) => [{ day: "2027-03-05", description: null, offers, aggregate: false }];
  const before = {
    [form!.url]: fine({ head: 1, events: [] }, form!.url),
    [future!.url]: { ...fine(only({ head: "Future" }), future!.url), at: at + 1 },
    [long!.url]: fine(
      { head: `<img src=x>${"long ".repeat(1_000)}`, events: events([{ price: "TBA", currency: null }]) },
      long!.url,
    ),
    [meetup.url]: fine(only({ head: "Refused" }), meetup.url),
    [refused!.url]: fine(only({ head: "Led to a refused site" }), "https://lu.ma/x"),
    [led!.url]: fine(only({ head: "Led to a list" }), "https://dev.events/x"),
    [money!.url]: fine({ head: null, events: events([{ price: 5, currency: "<b>" }]) }, money!.url),
    [junk!.url]: null,
    "not an address": fine(only({}), "https://a.example/"),
    "https://www.meetup.com/unlisted": fine(only({}), "https://www.meetup.com/unlisted"),
  } as unknown as Pages;
  const get = vi.fn<PublicGet>(async () => {
    throw new Refused("not now");
  });
  const { details, pages } = await read(
    [form!, future!, long!, meetup, refused!, led!, money!, junk!],
    get,
    before,
  );

  expect(get.mock.calls.map(([address]) => address).sort()).toEqual(
    [form!.url, future!.url, junk!.url, led!.url, refused!.url].sort(),
  );
  expect(Object.keys(details).sort()).toEqual([long!.id, money!.id].sort());
  expect(details[long!.id]!.description!.length).toBeLessThanOrEqual(300);
  expect(details[long!.id]!.description).toMatch(/^long long/);
  expect(details[long!.id]!.price).toBeUndefined();
  expect(details[money!.id]).toEqual({ price: { kind: "paid" } });
  expect(Object.keys(pages).filter((address) => /meetup|not an/.test(address))).toEqual([]);
});

test("does not wait for a page past its time", async () => {
  const late = at + 11 * 60_000;
  const listed = [event("answers"), event("never")];
  let time = at;
  let tooLate: (value: Awaited<ReturnType<PublicGet>>) => void = () => {};
  const get = vi.fn<PublicGet>((address) => {
    if (address.includes("answers")) return Promise.resolve(answer(html(meta("In time")), address));
    setTimeout(() => (time = late), 20);
    return new Promise((done) => (tooLate = done));
  });
  const result = await readDetails(listed, {}, get, () => time);
  expect(result.details).toEqual({ [listed[0]!.id]: { description: "In time" } });
  expect(result.problems).toEqual(["details: 1 pages wait for the next run"]);
  expect(Object.keys(result.pages)).toEqual([listed[0]!.url]);
  // What comes after all changes nothing.
  tooLate(answer(html(meta("Too late")), listed[1]!.url));
  await new Promise((done) => setTimeout(done, 5));
  expect(Object.keys(result.pages)).toEqual([listed[0]!.url]);

  time = at;
  const silent = vi.fn<PublicGet>(() => {
    setTimeout(() => (time = late), 20);
    return new Promise(() => {});
  });
  const many = Array.from({ length: 30 }, (_, i) => event(`e${i}`));
  const nothing = await readDetails(many, {}, silent, () => time);
  expect(silent).toHaveBeenCalledTimes(8);
  expect(nothing.pages).toEqual({});
  expect(nothing.problems).toEqual(["details: 30 pages wait for the next run"]);
});
