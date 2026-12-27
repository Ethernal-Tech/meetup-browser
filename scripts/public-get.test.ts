import { EventEmitter } from "node:events";
import type { ClientRequest, IncomingMessage, RequestOptions } from "node:http";
import { request } from "node:https";
import { isIP } from "node:net";
import { Readable } from "node:stream";
import { setFlagsFromString } from "node:v8";
import { runInNewContext } from "node:vm";
import { afterEach, expect, test, vi } from "vitest";
import { guardedLookup, HttpError, isPublicAddress, publicGet, Refused, type Resolve, type Send } from "./public-get";

/** The real one, watched, so that the default connection can be looked into. */
const connected = vi.hoisted(() => [] as string[]);
vi.mock("node:https", async (importOriginal) => {
  const real = await importOriginal<typeof import("node:https")>();
  return {
    ...real,
    request: vi.fn((url: URL, options: RequestOptions, answer: (response: IncomingMessage) => void) => {
      // Without it the name would be resolved for real.
      if (!options.lookup) throw new Error("a request without a lookup");
      const asked = real.request(url, options, answer);
      asked.on("socket", (socket) => socket.on("connect", () => connected.push(url.href)));
      return asked;
    }),
  };
});

/** How often a robots.txt was parsed. Not a vi.fn, which would hold on to every file. */
const parsed = vi.hoisted(() => ({ times: 0 }));
vi.mock("./robots", async (importOriginal) => {
  const real = await importOriginal<typeof import("./robots")>();
  return {
    ...real,
    robotsRules: (robotsTxt: string, agent: string) => {
      parsed.times += 1;
      return real.robotsRules(robotsTxt, agent);
    },
  };
});

afterEach(() => void vi.useRealTimers());

const open = [{ address: "93.184.215.14", family: 4 as const }];
const inside = [{ address: "10.0.0.7", family: 4 as const }];
/** The names with "inside" in them lead inside. */
const resolve: Resolve = async (hostname) => (hostname.includes("inside") ? inside : open);
const pause = async () => {};

interface Page {
  status?: number;
  type?: string;
  location?: string;
  encoding?: string;
  body?: string | AsyncIterable<Uint8Array>;
}

async function* one(text: string) {
  yield Buffer.from(text);
}

/** Pages by their address. Every other one is not there. `takes` is how long an answer takes. */
function web(
  pages: Record<string, Page>,
  { takes, ...options }: { largest?: number; deadline?: number; pause?: (ms: number) => Promise<void>; takes?: (url: string) => number } = {},
) {
  const sent: string[] = [];
  const signals: AbortSignal[] = [];
  const send: Send = async (url, { lookup, signal }) => {
    // As node:https does, which looks up a name and not an address.
    if (!isIP(url.hostname.replace(/^\[|\]$/g, ""))) {
      await new Promise<void>((done, fail) => lookup(url.hostname, { all: true }, (error) => (error ? fail(error) : done())));
    }
    sent.push(url.href);
    signals.push(signal);
    if (takes) await new Promise((done) => setTimeout(done, takes(url.href)));
    const page = pages[url.href] ?? { status: 404 };
    const body = page.body ?? "";
    return {
      status: page.status ?? 200,
      headers: { "content-type": page.type, location: page.location, "content-encoding": page.encoding },
      body: typeof body === "string" ? one(body) : body,
    };
  };
  const get = publicGet({ send, resolve, pause, ...options });
  return { get, sent, signals };
}

const to = (location: string): Page => ({ status: 302, location });
const page = "https://example.com/talk";
const robots = "https://example.com/robots.txt";
const rules = (text: string): Page => ({ body: `User-agent: *\n${text}` });

test("reads a page of a public host", async () => {
  const { get, sent } = web({ [page]: { type: "text/html; charset=utf-8", body: "<p>A talk</p>" } });
  expect(await get(page)).toEqual({ url: page, type: "text/html; charset=utf-8", body: Buffer.from("<p>A talk</p>") });
  expect(sent).toEqual([robots, page]);
});

test("refuses an address before it asks", async () => {
  const looked = vi.fn(resolve);
  const send = vi.fn<Send>();
  const get = publicGet({ send, resolve: looked, pause });
  for (const address of [
    "http://example.com/",
    "ftp://example.com/",
    "file:///etc/passwd",
    "data:text/html,x",
    "example.com",
    "/talk",
    "",
    "https://user@example.com/",
    "https://:secret@example.com/",
    "https://example.com:8443/",
    "https://example.com:80/",
    "https://./",
    "https://127.0.0.1/",
    "https://127.0.0.1./",
    "https://127.1/",
    "https://0x7f.1/",
    "https://2130706433/",
    "https://0177.0.0.1/",
    "https://%31%32%37.0.0.1/",
    "https://１２７.０.０.１/",
    "https://0/",
    "https://169.254.169.254/latest/meta-data/",
    "https://[::1]/",
    "https://[::]/",
    "https://[::ffff:127.0.0.1]/",
    "https://[::127.0.0.1]/",
    "https://[64:ff9b::a9fe:a9fe]/",
    "https://[2002:7f00:1::]/",
    "https://[fd00::1]/",
    "https://[fe80::1]/",
    // The same sites written in other ways.
    "https://www.meetup.com/a/events/1/",
    "https://WWW.MEETUP.COM./",
    "https://meetup%2ecom/",
    "https://ｍｅｅｔｕｐ。com/",
    "https://lu.ma:443/x",
    `https://example.com/${"a".repeat(2000)}`,
  ]) {
    await expect(get(address), address).rejects.toBeInstanceOf(Refused);
  }
  expect(send).not.toHaveBeenCalled();
  expect(looked).not.toHaveBeenCalled();
});

test("takes a public address in other forms", async () => {
  const { get } = web({
    "https://1.1.1.1/": { body: "a" },
    "https://[2606:4700:4700::1111]/": { body: "b" },
  });
  expect((await get("https://1.1.1.1:443/")).body.toString()).toBe("a");
  expect((await get("https://[2606:4700:4700::1111]/")).body.toString()).toBe("b");
});

test("answers a lookup in both forms", async () => {
  const answer = (found: Awaited<ReturnType<Resolve>> | Error, all: boolean) =>
    new Promise<unknown[]>((done) => {
      const resolved: Resolve = async () => {
        if (found instanceof Error) throw found;
        return found;
      };
      guardedLookup(resolved)("a.dev", { all }, (...given) => done(given));
    });
  const two = [...open, { address: "2606:4700:4700::1111", family: 6 as const }];
  expect(await answer(two, true)).toEqual([null, two]);
  expect(await answer(two, false)).toEqual([null, "93.184.215.14", 4]);
  for (const all of [true, false]) {
    for (const found of [[...open, ...inside], [...inside, ...open], [...open, { address: "::1", family: 6 as const }], [], [{ address: "odd", family: 4 as const }]]) {
      const [error] = await answer(found, all);
      expect(error, JSON.stringify(found)).toBeInstanceOf(Refused);
    }
    const unknown = new Error("ENOTFOUND");
    expect((await answer(unknown, all))[0]).toBe(unknown);
  }
});

test("checks every redirect again", async () => {
  for (const location of [
    "https://169.254.169.254/",
    "https://[::1]/",
    "https://www.meetup.com/",
    "//meetup.com/a",
    "http://example.com/talk",
    "https://user@example.com/",
    "https://example.com:8443/",
    "https://inside.example/",
    "https://[",
  ]) {
    const { get, sent } = web({ [page]: to(location) });
    await expect(get(page), location).rejects.toBeInstanceOf(Refused);
    expect(sent, location).toEqual([robots, page]);
  }
  // Its robots.txt counts too.
  const { get, sent } = web({ [page]: to("https://other.example/closed"), "https://other.example/robots.txt": rules("Disallow: /closed") });
  await expect(get(page)).rejects.toBeInstanceOf(Refused);
  expect(sent).toEqual([robots, page, "https://other.example/robots.txt"]);
  // As does that of the same host.
  const same = web({ [page]: to("/closed"), [robots]: rules("Disallow: /closed") });
  await expect(same.get(page)).rejects.toBeInstanceOf(Refused);
  expect(same.sent).toEqual([robots, page]);
});

test("stops at its limits", async () => {
  const hops = (count: number) => {
    const pages: Record<string, Page> = { [`https://example.com/${count}`]: { body: "end" } };
    for (let i = 0; i < count; i++) pages[`https://example.com/${i}`] = { status: [301, 302, 303, 307, 308][i % 5], location: `/${i + 1}` };
    return web(pages);
  };
  expect(await hops(3).get("https://example.com/0")).toMatchObject({ url: "https://example.com/3", body: Buffer.from("end") });
  const four = hops(4);
  await expect(four.get("https://example.com/0")).rejects.toBeInstanceOf(Refused);
  expect(four.sent).not.toContain("https://example.com/4");

  for (const [largest, parts] of [[250, 3], [200, 2]] as const) {
    let read = 0;
    let closed = false;
    const endless = async function* () {
      try {
        for (;;) {
          read += 1;
          yield new Uint8Array(100).fill(97);
        }
      } finally {
        closed = true;
      }
    };
    const { get, signals } = web({ [page]: { body: endless() } }, { largest });
    expect((await get(page)).body.toString()).toBe("a".repeat(largest));
    expect(read).toBe(parts);
    expect(closed).toBe(true);
    expect(signals.at(-1)?.aborted).toBe(true);
  }
  const long = web({ [page]: { body: "a".repeat(1_000_001) } });
  expect((await long.get(page)).body.length).toBe(1_000_000);
});

test("tells a status, and reads no body of it", async () => {
  const body = async function* (): AsyncGenerator<Uint8Array> {
    throw new Error("the body was read");
  };
  // A redirect that says not where to is a status like any other.
  for (const status of [301, 304, 404, 429, 500]) {
    const { get, signals } = web({ [page]: { status, body: body() } });
    const error = await get(page).catch((error: unknown) => error);
    expect(error, `${status}`).toBeInstanceOf(HttpError);
    expect(error).toMatchObject({ status });
    expect(signals.every((signal) => signal.aborted)).toBe(true);
  }
});

test("takes no packed answer", async () => {
  for (const encoding of ["gzip", "br", "identity, gzip"]) {
    const { get } = web({ [page]: { encoding, body: "x" } });
    await expect(get(page), encoding).rejects.toBeInstanceOf(Refused);
  }
  const { get } = web({ [page]: { encoding: "Identity", body: "x" } });
  expect((await get(page)).body.toString()).toBe("x");
});

test("obeys robots.txt", async () => {
  const file = "User-agent: *\nDisallow: /\n\nUser-agent: event-list-reader\nDisallow: /closed\nAllow: /closed/open\nDisallow: /*.pdf$\nDisallow: /find?q=";
  const { get, sent } = web({
    [robots]: { body: file },
    [page]: { body: "talk" },
    "https://example.com/closed/open": { body: "open" },
  });
  expect((await get(page)).body.toString()).toBe("talk");
  expect((await get("https://example.com/closed/open")).body.toString()).toBe("open");
  for (const path of ["/closed", "/%63losed", "/a/b.pdf", "/find?q=1", "/x/../closed"]) {
    await expect(get(`https://example.com${path}`), path).rejects.toBeInstanceOf(Refused);
  }
  // Read once, and the refused pages were not asked for.
  expect(sent).toEqual([robots, page, "https://example.com/closed/open"]);

  // A redirected file counts for the host that was asked first, after five steps at most.
  const moved = (steps: number) => {
    const pages: Record<string, Page> = { [robots]: to("https://files.example/0"), [page]: { body: "talk" } };
    for (let i = 0; i < steps - 1; i++) pages[`https://files.example/${i}`] = to(`/${i + 1}`);
    pages[`https://files.example/${steps - 1}`] = rules("Disallow: /closed");
    return web(pages);
  };
  const five = moved(5);
  await expect(five.get("https://example.com/closed")).rejects.toBeInstanceOf(Refused);
  expect((await five.get(page)).body.toString()).toBe("talk");
  // Without a robots.txt of the other host.
  expect(five.sent).not.toContain("https://files.example/robots.txt");
  expect(five.sent).toHaveLength(7);
  const six = moved(6);
  await expect(six.get(page)).rejects.toBeInstanceOf(Refused);
  expect(six.sent).not.toContain("https://files.example/5");

  // It leads nowhere that a page may not.
  for (const location of ["https://[::1]/", "https://www.meetup.com/robots.txt", "https://inside.example/", "http://example.com/robots.txt"]) {
    const away = web({ [robots]: to(location), [page]: { body: "talk" } });
    await expect(away.get(page), location).rejects.toBeInstanceOf(Refused);
    expect(away.sent, location).toEqual([robots]);
  }

  for (const status of [400, 401, 403, 404, 410]) {
    const none = web({ [robots]: { status, body: "User-agent: *\nDisallow: /" }, [page]: { body: "talk" } });
    expect((await none.get(page)).body.toString(), `${status}`).toBe("talk");
  }
  for (const broken of [{ status: 500 }, { status: 503 }, { status: 302 }, { body: "x", encoding: "gzip" }]) {
    const down = web({ [robots]: broken, [page]: { body: "talk" } });
    await expect(down.get(page)).rejects.toBeInstanceOf(Refused);
    // For this instance: it is not asked again.
    await expect(down.get(page)).rejects.toBeInstanceOf(Refused);
    expect(down.sent).toEqual([robots]);
  }
});

test("refuses a host that does not answer for robots.txt, and asks it once", async () => {
  let asked = 0;
  const send: Send = async () => {
    asked += 1;
    throw new Error("ECONNRESET");
  };
  const get = publicGet({ send, resolve, pause });
  const both = await Promise.allSettled([get(page), get("https://example.com./other")]);
  expect(both.map((one) => one.status === "rejected" && one.reason instanceof Refused)).toEqual([true, true]);
  expect(asked).toBe(1);
});

test("reads only the first megabyte of robots.txt", async () => {
  const filler = `#${"x".repeat(98)}\n`.repeat(10_000);
  // The limit of the pages is another one.
  const { get } = web({ [robots]: { body: `User-agent: *\nDisallow: /early\n${filler}Disallow: /late\n` }, "https://example.com/late": { body: "late" } }, { largest: 10 });
  await expect(get("https://example.com/early")).rejects.toBeInstanceOf(Refused);
  expect((await get("https://example.com/late")).body.toString()).toBe("late");
});

test("waits no longer than 15 seconds for an answer", async () => {
  vi.useFakeTimers();
  const never = new Promise<never>(() => {});
  const stuck = async function* () {
    yield new Uint8Array(1);
    await never;
  };
  // Whether or not the one that sends heeds the signal.
  for (const answer of [() => never, async () => ({ status: 200, headers: {}, body: stuck() })]) {
    const signals: AbortSignal[] = [];
    const send: Send = async (url, { signal }) => {
      if (url.pathname === "/robots.txt") return { status: 404, headers: {}, body: one("") };
      signals.push(signal);
      return answer();
    };
    let done: unknown;
    void publicGet({ send, resolve, pause })(page).catch((error: unknown) => (done = error));
    await vi.advanceTimersByTimeAsync(14_999);
    expect(done).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1);
    expect(done).toBeInstanceOf(Refused);
    expect(signals[0]?.aborted).toBe(true);
  }
});

test("asks one host once a second", async () => {
  vi.useFakeTimers();
  const calls: [string, number][] = [];
  const start = Date.now();
  const send: Send = async (url) => {
    calls.push([url.href, Date.now() - start]);
    return { status: url.pathname === "/robots.txt" ? 404 : 200, headers: {}, body: one("") };
  };
  const get = publicGet({ send, resolve });
  const all = Promise.all(["https://a.dev/1", "https://a.dev./2", "https://b.dev/1"].map((address) => get(address)));
  await vi.runAllTimersAsync();
  await all;
  expect(Object.fromEntries(calls)).toEqual({
    "https://a.dev/robots.txt": 0,
    "https://b.dev/robots.txt": 0,
    "https://a.dev/1": 1000,
    "https://b.dev/1": 1000,
    "https://a.dev./2": 2000,
  });
});

test("goes on with a host after a request that failed", async () => {
  vi.useFakeTimers();
  const calls: [string, number][] = [];
  const start = Date.now();
  const send: Send = async (url) => {
    calls.push([url.pathname, Date.now() - start]);
    if (url.pathname === "/1") throw new Error("read ECONNRESET");
    return { status: url.pathname === "/robots.txt" ? 404 : 200, headers: {}, body: one("two") };
  };
  const get = publicGet({ send, resolve });
  const both = Promise.allSettled([get("https://a.dev/1"), get("https://a.dev/2")]);
  await vi.runAllTimersAsync();
  expect(await both).toMatchObject([
    { status: "rejected", reason: { message: "a.dev cannot be read", cause: { message: "read ECONNRESET" } } },
    { status: "fulfilled", value: { body: Buffer.from("two") } },
  ]);
  // The pause holds after the failed one too.
  expect(calls).toEqual([
    ["/robots.txt", 0],
    ["/1", 1000],
    ["/2", 2000],
  ]);
});

/** The pause of the reader itself, which the fake clock runs. */
const clocked = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

/** What came of a call so far. */
function watch(call: Promise<{ url: string }>) {
  const came: { url?: string; error?: unknown } = {};
  call.then(
    ({ url }) => (came.url = url),
    (error: unknown) => (came.error = error),
  );
  return came;
}

test("takes no longer than a minute for one page", async () => {
  vi.useFakeTimers();
  // Each request is in time, all of them are not.
  const { get, sent, signals } = web(
    { [page]: to("/2"), "https://example.com/2": to("/3"), "https://example.com/3": to("/4"), "https://example.com/4": { body: "end" } },
    { pause: clocked, takes: () => 13_000 },
  );
  const came = watch(get(page));
  await vi.advanceTimersByTimeAsync(59_999);
  expect(came).toEqual({});
  await vi.advanceTimersByTimeAsync(1);
  expect(came.error).toEqual(new Refused("example.com took too long"));
  expect(came.error).toBeInstanceOf(Refused);
  expect(signals.at(-1)?.aborted).toBe(true);
  await vi.runAllTimersAsync();
  expect(sent).toEqual([robots, page, "https://example.com/2", "https://example.com/3", "https://example.com/4"]);
});

test("times a call whose robots.txt is known", async () => {
  vi.useFakeTimers();
  const { get } = web(
    { "https://example.com/known": { body: "x" }, [page]: to("/2"), "https://example.com/2": to("/3"), "https://example.com/3": { body: "end" } },
    // The first call takes 5 s with its robots.txt, the second would take 8 s without it.
    { pause: clocked, deadline: 6_000, takes: () => 2_000 },
  );
  const before = watch(get("https://example.com/known"));
  await vi.runAllTimersAsync();
  expect(before.url).toBeDefined();
  const came = watch(get(page));
  await vi.runAllTimersAsync();
  expect(came.error).toEqual(new Refused("example.com took too long"));
});

test("counts the time of a call from its first request", async () => {
  vi.useFakeTimers();
  const addresses = Array.from({ length: 10 }, (_, i) => `https://a.dev/${i}`);
  const { get } = web(Object.fromEntries(addresses.map((address) => [address, { body: "x" }])), { pause: clocked, deadline: 5_000, takes: () => 100 });
  const came = addresses.map((address) => watch(get(address)));
  await vi.runAllTimersAsync();
  // The last one waited for its turn longer than it may take.
  expect(came.map((one) => one.url)).toEqual(addresses);
});

test("keeps robots.txt for others when one call is out of time", async () => {
  vi.useFakeTimers();
  const { get, sent } = web(
    { [robots]: rules("Disallow: /closed"), [page]: { body: "x" }, "https://example.com/other": { body: "y" } },
    { pause: clocked, deadline: 5_000, takes: (url) => (url === robots ? 10_000 : 100) },
  );
  const first = watch(get(page));
  const second = watch(get("https://example.com/other"));
  await vi.advanceTimersByTimeAsync(5_000);
  expect(first.error).toBeInstanceOf(Refused);
  expect(second).toEqual({});
  await vi.runAllTimersAsync();
  expect(second.url).toBe("https://example.com/other");
  // Read once, and nothing more for the one that gave up.
  expect(sent).toEqual([robots, "https://example.com/other"]);
});

const eight = Array.from({ length: 8 }, (_, i) => `https://b.dev/${i}`);
const bodies = (addresses: string[]) => Object.fromEntries(addresses.map((address) => [address, { body: "x" }]));

test("does not count the pause before the first request of a call", async () => {
  vi.useFakeTimers();
  const addresses = ["https://a.dev/1", "https://a.dev/2"];
  // The second waits 1 s for the pause, and then its own request takes 2 s.
  const { get } = web(bodies(addresses), { pause: clocked, deadline: 2_500, takes: (url) => (url.endsWith("/2") ? 2_000 : 100) });
  const came = addresses.map((address) => watch(get(address)));
  await vi.runAllTimersAsync();
  expect(came.map((one) => one.url)).toEqual(addresses);
});

test("reads what waited in a queue longer than a call may take", async () => {
  vi.useFakeTimers();
  const { get, sent } = web(
    { ...bodies(eight), "https://a.dev/": to("https://b.dev/from-a"), "https://b.dev/from-a": { body: "a" } },
    { pause: clocked, deadline: 5_000, takes: () => 100 },
  );
  const others = eight.map((address) => watch(get(address)));
  const came = watch(get("https://a.dev/"));
  await vi.runAllTimersAsync();
  // Sent after all that were ahead of it, about 9 s after its first request.
  expect(sent.slice(-2)).toEqual(["https://b.dev/7", "https://b.dev/from-a"]);
  expect(came.url).toBe("https://b.dev/from-a");
  expect(others.map((one) => one.url)).toEqual(eight);
});

test("lets many calls to one host wait out their redirects", async () => {
  vi.useFakeTimers();
  const addresses = Array.from({ length: 70 }, (_, i) => `https://a.dev/${i}`);
  const pages = Object.fromEntries(addresses.flatMap((address) => [[address, to(`${address}/`)], [`${address}/`, { body: "x" }]]));
  const { get } = web(pages, { pause: clocked, takes: () => 100 });
  const came = addresses.map((address) => watch(get(address)));
  await vi.runAllTimersAsync();
  expect(came.map((one) => one.url)).toEqual(addresses.map((address) => `${address}/`));
});

test("does not count the wait of its robots.txt in a queue", async () => {
  vi.useFakeTimers();
  const { get } = web(
    { ...bodies(eight), [robots]: to("https://b.dev/for-example"), [page]: { body: "talk" } },
    { pause: clocked, deadline: 5_000, takes: () => 100 },
  );
  const others = eight.map((address) => watch(get(address)));
  const came = watch(get(page));
  await vi.runAllTimersAsync();
  expect(came.url).toBe(page);
  expect(others.map((one) => one.url)).toEqual(eight);
});

test("does not count the wait for the robots.txt that another call reads", async () => {
  vi.useFakeTimers();
  const { get } = web(
    { "https://b.dev/1": { body: "x" }, "https://a.dev/": to("https://b.dev/2"), "https://b.dev/2": { body: "y" } },
    { pause: clocked, deadline: 5_000, takes: (url) => (url === "https://b.dev/robots.txt" ? 10_000 : 100) },
  );
  const reads = watch(get("https://b.dev/1"));
  const came = watch(get("https://a.dev/"));
  await vi.advanceTimersByTimeAsync(9_000);
  expect(came).toEqual({});
  await vi.runAllTimersAsync();
  expect(came.url).toBe("https://b.dev/2");
  // The one that reads it is timed.
  expect(reads.error).toEqual(new Refused("b.dev took too long"));
});

test("does not send what a call is out of time for after a pause", async () => {
  vi.useFakeTimers();
  const { get, sent } = web({ [page]: { body: "x" } }, { pause: clocked, deadline: 2_500, takes: () => 2_000 });
  const came = watch(get(page));
  await vi.advanceTimersByTimeAsync(2_500);
  expect(came.error).toBeInstanceOf(Refused);
  await vi.runAllTimersAsync();
  expect(sent).toEqual([robots]);
});

test("leaves no timer of a call behind", async () => {
  vi.useFakeTimers();
  const { get } = web({ [page]: { body: "x" }, "https://closed.example/robots.txt": { status: 500 } });
  await get(page);
  await expect(get("https://example.com/none")).rejects.toBeInstanceOf(HttpError);
  await expect(get("https://closed.example/")).rejects.toBeInstanceOf(Refused);
  expect(vi.getTimerCount()).toBe(0);
});

test("parses robots.txt once for a host", async () => {
  parsed.times = 0;
  const { get } = web({ [robots]: rules("Disallow: /closed"), [page]: { body: "x" } });
  await get(page);
  await get(page);
  await expect(get("https://example.com/closed")).rejects.toBeInstanceOf(Refused);
  expect(parsed.times).toBe(1);
});

setFlagsFromString("--expose-gc");
const gc = runInNewContext("gc") as () => void;
const held = () => {
  gc();
  gc();
  const { heapUsed, arrayBuffers } = process.memoryUsage();
  return heapUsed + arrayBuffers;
};

test("keeps of robots.txt no more than its rules, and no answer", async () => {
  const send: Send = async (url) => {
    const file = `User-agent: *\nDisallow: /closed-for-${url.hostname}\n#${"x".repeat(900_000)}`;
    return { status: 200, headers: {}, body: one(url.pathname === "/robots.txt" ? file : "x".repeat(900_000)) };
  };
  const get = publicGet({ send, resolve, pause });
  await get("https://first.example/");
  const before = held();
  for (let i = 0; i < 40; i++) await get(`https://host-${i}.example/`);
  // 40 files are 36 MB, and so are 40 pages.
  expect(held() - before).toBeLessThan(5_000_000);
  // The rules are still there.
  await expect(get("https://host-7.example/closed-for-host-7.example")).rejects.toBeInstanceOf(Refused);
});

test("refuses a host with more rules than are read", async () => {
  const { get, sent } = web({ [robots]: rules("Disallow: /x\n".repeat(2001)), [page]: { body: "x" } });
  await expect(get(page)).rejects.toThrow("robots.txt of example.com has more rules than are read");
  await expect(get(page)).rejects.toBeInstanceOf(Refused);
  expect(sent).toEqual([robots]);
});

test("knows the addresses that lead inside", () => {
  const private4 = [
    "0.0.0.0",
    "0.1.2.3",
    "10.0.0.1",
    "10.255.255.255",
    "100.64.0.1",
    "100.127.255.255",
    "127.0.0.1",
    "127.255.255.254",
    "169.254.169.254",
    "172.16.0.1",
    "172.31.255.255",
    "192.0.0.1",
    "192.0.2.1",
    "192.88.99.1",
    "192.168.1.1",
    "198.18.0.1",
    "198.19.255.255",
    "198.51.100.1",
    "203.0.113.1",
    "224.0.0.1",
    "239.255.255.250",
    "240.0.0.1",
    "255.255.255.255",
    // Of the cloud the job runs in, although it looks public.
    "168.63.129.16",
  ];
  const private6 = [
    "::",
    "::1",
    "::7f00:1",
    "fc00::1",
    "fd12:3456::1",
    "fe80::1",
    "fe80::1%eth0",
    "2606:4700::1%eth0",
    "fec0::1",
    "ff02::1",
    "100::1",
    "64:ff9b::101:101",
    "64:ff9b:1::1",
    "2001::1",
    "2001:2::1",
    "2001:20::1",
    "2001:db8::1",
    "2002:101:101::1",
    "3ffe::1",
    "3fff::1",
    "5f00::1",
  ];
  for (const address of [...private4, ...private6]) expect(isPublicAddress(address), address).toBe(false);
  // Every IPv6 form of an IPv4 address, whatever it carries.
  for (const address of [...private4, "1.1.1.1"]) {
    expect(isPublicAddress(`::ffff:${address}`), address).toBe(false);
    expect(isPublicAddress(`64:ff9b::${address}`), address).toBe(false);
  }
  for (const address of ["", "example.com", "[::1]", "127.1", "0x7f000001", " 1.1.1.1"]) {
    expect(isPublicAddress(address), address).toBe(false);
  }
  for (const address of ["1.1.1.1", "8.8.8.8", "100.63.255.255", "100.128.0.1", "172.32.0.1", "192.0.3.1", "198.20.0.1", "2606:4700:4700::1111", "2a00:1450:4001::1", "2001:4860:4860::8888"]) {
    expect(isPublicAddress(address), address).toBe(true);
  }
});

test("the default connection checks the address", async () => {
  const looked = vi.fn<Resolve>(async () => [{ address: "127.0.0.1", family: 4 }]);
  const get = publicGet({ resolve: looked, pause });
  await expect(get("https://example.com/")).rejects.toThrow(new Refused("example.com leads to an address that is not public"));
  expect(looked).toHaveBeenCalledWith("example.com");
  expect(connected).toEqual([]);
  // No shared agent, which could hand over a connection that was made without the check.
  expect(vi.mocked(request).mock.calls[0]?.[1]).toMatchObject({
    agent: false,
    headers: { "user-agent": "event-list-reader/1.0", "accept-encoding": "identity" },
  });
});

/** An answer of node:https without a connection. */
function answersOnce(response: { statusCode: number; headers: Record<string, string>; text: string } | null) {
  vi.mocked(request).mockImplementationOnce(((_url: URL, _options: unknown, answer: (message: unknown) => void) => {
    const asked = Object.assign(new EventEmitter(), {
      end: () =>
        queueMicrotask(() => {
          if (!response) return void asked.emit("close");
          answer(Object.assign(Readable.from([Buffer.from(response.text)]), response));
        }),
    });
    return asked as unknown as ClientRequest;
  }) as unknown as typeof request);
}

test("the default connection gives what the server says", async () => {
  answersOnce({ statusCode: 404, headers: {}, text: "" });
  answersOnce({ statusCode: 301, headers: { location: "/talk" }, text: "" });
  answersOnce({ statusCode: 200, headers: { "content-type": "text/html" }, text: "A talk" });
  const get = publicGet({ resolve, pause });
  expect(await get("https://example.com/")).toEqual({ url: page, type: "text/html", body: Buffer.from("A talk") });

  // A connection that ends without an answer is not waited for.
  answersOnce({ statusCode: 404, headers: {}, text: "" });
  answersOnce(null);
  await expect(publicGet({ resolve, pause })(page)).rejects.toBeInstanceOf(Refused);
});

test("the default connection is closed through its signal", async () => {
  vi.mocked(request).mockClear();
  answersOnce({ statusCode: 404, headers: {}, text: "no robots.txt" });
  answersOnce({ statusCode: 200, headers: {}, text: "a long text" });
  answersOnce({ statusCode: 404, headers: {}, text: "not there" });
  const get = publicGet({ resolve, pause, largest: 4 });
  expect((await get("https://example.com/a")).body.toString()).toBe("a lo");
  await expect(get("https://example.com/b")).rejects.toMatchObject({ status: 404 });
  const signals = vi.mocked(request).mock.calls.map((call) => (call[1] as unknown as RequestOptions).signal);
  // After a 404, and after the limit of the size.
  expect(signals.map((signal) => signal?.aborted)).toEqual([true, true, true]);
});

test("the default connection tells that an answer is packed", async () => {
  answersOnce({ statusCode: 404, headers: {}, text: "" });
  answersOnce({ statusCode: 200, headers: { "content-encoding": "gzip" }, text: "packed" });
  const error = await publicGet({ resolve, pause })(page).catch((error: unknown) => error);
  expect(error).toBeInstanceOf(Refused);
  expect(error).toEqual(new Refused("example.com sends a packed answer"));
});
