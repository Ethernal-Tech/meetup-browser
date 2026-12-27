// Reads pages whose addresses come from other people's lists, in a job that runs in our CI. So only a
// public https page of a site that we may read, and only as much of it as is needed. scripts/get.ts
// is for our own sources.
import { lookup } from "node:dns/promises";
import { request } from "node:https";
import { BlockList, isIP, type LookupFunction } from "node:net";
import { refusedHost } from "./refused";
import { allowedByRules, robotsRules, type Rule } from "./robots";

export interface Answer {
  status: number;
  headers: Record<string, string | undefined>;
  body: AsyncIterable<Uint8Array>;
}
export type Send = (url: URL, options: { lookup: LookupFunction; signal: AbortSignal }) => Promise<Answer>;
export type Resolve = (hostname: string) => Promise<{ address: string; family: 4 | 6 }[]>;
/** The page is not read: a rule forbids it, or there is no answer. */
export class Refused extends Error {}
/** The site answered, and not with the page. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}
export type PublicGet = (address: string) => Promise<{ url: string; type: string; body: Buffer }>;

const AGENT = "event-list-reader/1.0";
const PAUSE_MS = 1_000;
const TIMEOUT_MS = 15_000;
/** For all that one call asks for, of which there can be some thirty requests, and its pauses. */
const DEADLINE_MS = 60_000;
const mostRedirects = 3;
const mostRobotsRedirects = 5;
const largestRobots = 1_000_000;
/** No page needs a longer one, and the rules of robots.txt are matched against it. */
const longestAddress = 2_000;

const inside4 = new BlockList();
for (const [net, prefix] of [
  ["0.0.0.0", 8], // this network, unspecified
  ["10.0.0.0", 8], // private
  ["100.64.0.0", 10], // carrier-grade NAT
  ["127.0.0.0", 8], // loopback
  ["169.254.0.0", 16], // link-local
  ["172.16.0.0", 12], // private
  ["192.0.0.0", 24], // protocol assignments
  ["192.0.2.0", 24], // documentation
  ["192.88.99.0", 24], // 6to4 relays
  ["192.168.0.0", 16], // private
  ["198.18.0.0", 15], // benchmarking
  ["198.51.100.0", 24], // documentation
  ["203.0.113.0", 24], // documentation
  ["224.0.0.0", 4], // multicast
  ["240.0.0.0", 4], // reserved, and broadcast
  // The host of a machine in Azure, which the runners of GitHub are.
  ["168.63.129.16", 32],
] as const) {
  inside4.addSubnet(net, prefix, "ipv4");
}

// Only global unicast is public in IPv6. That leaves out loopback, unspecified, link-local, unique
// local, multicast, and the forms that carry an IPv4 address (mapped, 64:ff9b::/96). These lists are
// apart from that of IPv4, because a BlockList holds an IPv4 address against its IPv6 rules too.
const global6 = new BlockList();
global6.addSubnet("2000::", 3, "ipv6");
const inside6 = new BlockList();
for (const [net, prefix] of [
  ["2001::", 23], // protocol assignments, with Teredo and benchmarking
  ["2001:db8::", 32], // documentation
  ["2002::", 16], // 6to4, which carries an IPv4 address
  ["3ffe::", 16], // reserved
  ["3fff::", 20], // documentation
] as const) {
  inside6.addSubnet(net, prefix, "ipv6");
}

export function isPublicAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) return !inside4.check(address, "ipv4");
  // A zone names a network of this machine.
  if (family !== 6 || address.includes("%")) return false;
  return global6.check(address, "ipv6") && !inside6.check(address, "ipv6");
}

/** Looks a name up for a connection, and fails it if any of the addresses leads inside. */
export function guardedLookup(resolve: Resolve): LookupFunction {
  return (hostname, options, callback) => {
    const checked = async () => {
      const found = await resolve(hostname);
      if (found.length === 0 || !found.every(({ address }) => isPublicAddress(address))) {
        throw new Refused(`${hostname} leads to an address that is not public`);
      }
      return found;
    };
    void checked().then(
      (found) => {
        if (options.all) callback(null, found);
        else callback(null, found[0]!.address, found[0]!.family);
      },
      (error: NodeJS.ErrnoException) => callback(error, []),
    );
  };
}

const resolveName: Resolve = async (hostname) =>
  (await lookup(hostname, { all: true })).map(({ address, family }) => ({ address, family: family === 6 ? 6 : 4 }));

const send: Send = (url, { lookup, signal }) =>
  new Promise((resolve, reject) => {
    // Without a shared agent, so that the address that was checked is the one connected to.
    const options = { agent: false, lookup, signal, headers: { "user-agent": AGENT, "accept-encoding": "identity" } };
    const asked = request(url, options, (response) => {
      // Who reads the body is told as well. Without a listener an error here could end the job.
      response.on("error", () => {});
      resolve({
        status: response.statusCode ?? 0,
        headers: {
          "content-type": response.headers["content-type"],
          "content-encoding": response.headers["content-encoding"],
          location: response.headers.location,
        },
        body: response,
      });
    });
    asked.on("error", reject);
    // Such as after an answer that switches protocols. After an answer this does nothing.
    asked.on("close", () => reject(new Error("closed without an answer")));
    asked.end();
  });

/** The address if it may be asked, as far as the address itself tells. Names are checked when looked up. */
function admit(address: string, base?: URL): URL {
  const url = URL.parse(address, base);
  if (!url || url.href.length > longestAddress) throw new Refused("not an address that is read");
  if (url.protocol !== "https:" || url.username || url.password || url.port) {
    throw new Refused("only https is read, without a user or a port");
  }
  const host = hostOf(url);
  // An address in place of a name is connected to without a lookup.
  const literal = host.startsWith("[") ? host.slice(1, -1) : host;
  if (!host || (isIP(literal) && !isPublicAddress(literal))) throw new Refused("the address is not public");
  if (refusedHost(host)) throw new Refused(`${host} is not read`);
  return url;
}

/** The host without the dot that may end a name. */
function hostOf({ hostname }: URL): string {
  let end = hostname.length;
  while (hostname[end - 1] === ".") end -= 1;
  return hostname.slice(0, end);
}

const redirects = new Set([301, 302, 303, 307, 308]);

async function firstOf(body: AsyncIterable<Uint8Array>, largest: number): Promise<Buffer> {
  const parts: Uint8Array[] = [];
  let size = 0;
  for await (const part of body) {
    const kept = part.subarray(0, largest - size);
    parts.push(kept);
    size += kept.length;
    // Leaving the loop closes the body.
    if (size >= largest) break;
  }
  return Buffer.concat(parts);
}

/**
 * The time of one call. It counts from its first request, and stands still while the call waits for
 * requests of others: how long those take says nothing about the hosts that it asks.
 */
function deadlineOf(ms: number) {
  const over = new AbortController();
  const late = new Promise<never>((_, reject) => over.signal.addEventListener("abort", () => reject(over.signal.reason)));
  // Who waits is told. A call that is not waiting is not to end the job.
  late.catch(() => {});
  let left = ms;
  let since = 0;
  /** The host of the first request. */
  let first: string | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  // A shared robots.txt read may go on to tell a call that is over, which then starts nothing.
  const run = () => {
    if (timer || over.signal.aborted) return;
    since = performance.now();
    timer = setTimeout(() => over.abort(new Refused(`${first} took too long`)), left);
  };
  const stop = () => {
    if (!timer) return;
    clearTimeout(timer);
    timer = undefined;
    left -= performance.now() - since;
  };
  return {
    signal: over.signal,
    /** Rejects when the time is over. */
    late,
    /** A request of the call goes out. */
    start: (host: string) => {
      first ??= host;
      run();
    },
    stop,
    /** Runs on, if it has started. */
    resume: () => {
      if (first) run();
    },
    end: stop,
  };
}
type Deadline = ReturnType<typeof deadlineOf>;

/**
 * Reads public pages, of one host never more than one in a second.
 *
 * A call may take longer than `deadline`, which does not count waiting for other calls, and it
 * cannot be called off. A caller with a time limit must keep its own.
 */
export function publicGet({
  send: sendTo = send,
  resolve = resolveName,
  largest = 1_000_000,
  deadline = DEADLINE_MS,
  pause = (ms: number) => new Promise<void>((done) => setTimeout(done, ms)),
} = {}): PublicGet {
  const lookup = guardedLookup(resolve);
  /** Of the last request to a host: when it is done, and when the pause after it is over. */
  const turns = new Map<string, { done: Promise<unknown>; ready: Promise<unknown> }>();
  const robots = new Map<string, Promise<Rule[]>>();

  /** One request. The body is read of a page only, and the connection is closed after. */
  async function once(url: URL, most: number, call?: AbortSignal): Promise<Answer & { bytes: Buffer }> {
    const host = hostOf(url);
    const done = new AbortController();
    const timer = setTimeout(() => done.abort(new Refused(`${host} gave no answer in time`)), TIMEOUT_MS);
    // Whether or not the one that sends heeds the signal.
    const late = new Promise<never>((_, reject) => done.signal.addEventListener("abort", () => reject(done.signal.reason)));
    const giveUp = () => done.abort(call?.reason);
    call?.addEventListener("abort", giveUp);
    const answered = async () => {
      const answer = await sendTo(url, { lookup, signal: done.signal });
      if (answer.status < 200 || answer.status >= 300) return { ...answer, bytes: Buffer.alloc(0) };
      const encoding = answer.headers["content-encoding"];
      if (encoding && encoding.toLowerCase() !== "identity") throw new Refused(`${host} sends a packed answer`);
      return { ...answer, bytes: await firstOf(answer.body, most) };
    };
    try {
      return await Promise.race([answered(), late]);
    } catch (error) {
      if (error instanceof Refused) throw error;
      throw new Refused(`${host} cannot be read`, { cause: error });
    } finally {
      clearTimeout(timer);
      call?.removeEventListener("abort", giveUp);
      done.abort();
    }
  }

  /**
   * `once`, when the host has had its pause. The time of the call that asks (`time`) stands still
   * while others are ahead, and runs for the pause and the request. With `call`, the request is one
   * that only this call waits for, and is not sent when its time is over.
   */
  function ask(url: URL, most: number, time: Deadline, call?: AbortSignal) {
    const host = hostOf(url);
    const before = turns.get(host);
    let sent = false;
    time.stop();
    const answer = Promise.resolve(before?.done)
      .then(() => {
        time.resume();
        return before?.ready;
      })
      .then(() => {
        call?.throwIfAborted();
        sent = true;
        time.start(host);
        return once(url, most, call);
      });
    // Settles as the answer does, but does not hold it.
    const done = answer.then(
      () => {},
      () => {},
    );
    turns.set(host, { done, ready: done.then(() => (sent ? pause(PAUSE_MS) : undefined)) });
    return answer;
  }

  /**
   * The rules that count for the host of `page`, none when it has no robots.txt. Calls share this,
   * so the time of one call does not end it: each request has its own limit. `time` is that of the
   * call that reads it.
   */
  async function readRobots(page: URL, time: Deadline): Promise<Rule[]> {
    const host = hostOf(page);
    let url = new URL("/robots.txt", page);
    for (let followed = 0; ; followed += 1) {
      const { status, headers, bytes } = await ask(url, largestRobots, time);
      if (status >= 200 && status < 300) {
        const rules = robotsRules(bytes.toString("utf8"), AGENT);
        if (!rules) throw new Refused(`robots.txt of ${host} has more rules than are read`);
        return rules;
      }
      // RFC 9309: a site that has no such file forbids nothing.
      if (status >= 400 && status < 500) return [];
      if (!redirects.has(status) || !headers.location || followed === mostRobotsRedirects) {
        throw new Refused(`robots.txt of ${host} cannot be read`);
      }
      url = admit(headers.location, url);
    }
  }

  async function mayRead(url: URL, time: Deadline): Promise<void> {
    const host = hostOf(url);
    let rules = robots.get(host);
    // Once, and a host that could not be asked stays refused.
    if (!rules) robots.set(host, (rules = readRobots(url, time)));
    // Another call reads it, and its requests are not ours.
    else time.stop();
    // The request for the page, which follows, runs the time on.
    if (!allowedByRules(await Promise.race([rules, time.late]), url.pathname + url.search)) {
      throw new Refused(`robots.txt of ${host} forbids the page`);
    }
  }

  async function read(address: string, time: Deadline) {
    let url = admit(address);
    for (let followed = 0; ; followed += 1) {
      await mayRead(url, time);
      const { status, headers, bytes } = await Promise.race([ask(url, largest, time, time.signal), time.late]);
      if (status >= 200 && status < 300) return { url: url.href, type: headers["content-type"] ?? "", body: bytes };
      if (!redirects.has(status) || !headers.location) {
        throw new HttpError(status, `HTTP ${status} of ${hostOf(url)}`);
      }
      if (followed === mostRedirects) throw new Refused(`${hostOf(url)} redirects too often`);
      url = admit(headers.location, url);
    }
  }

  return async (address) => {
    const time = deadlineOf(deadline);
    try {
      return await read(address, time);
    } finally {
      time.end();
    }
  };
}
