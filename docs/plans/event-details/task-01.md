# Task 01 — Read a public page safely

**Goal:** A reader for addresses that come from other people's lists and run in our CI. It reads only
public https pages of sites we may read, and only as much as it needs. It also adds the two types
that tasks 02 and 03 share.

**Estimate:** 2.5 h. **Branch:** `feat/details-01-public-get`.
**PR title:** `feat(details): read public pages within limits`.

**Touches:**

- Create: `scripts/public-get.ts`, `scripts/public-get.test.ts`, `scripts/refused.ts`,
  `scripts/refused.test.ts`, `scripts/robots.ts`, `scripts/robots.test.ts`
- Modify: `src/lib/events/types.ts` (`Detail`, `MergedEvent.details`)

**Interfaces:**

- Consumes: nothing. `scripts/get.ts` stays as it is: it reads our fixed sources.
- Produces:

```ts
export interface Answer {
  status: number;
  headers: Record<string, string | undefined>;
  body: AsyncIterable<Uint8Array>;
}
export type Send = (url: URL, options: { lookup: import("node:net").LookupFunction; signal: AbortSignal }) => Promise<Answer>;
export type Resolve = (hostname: string) => Promise<{ address: string; family: 4 | 6 }[]>;
export class Refused extends Error {}
export class HttpError extends Error { status: number }
export type PublicGet = (address: string) => Promise<{ url: string; type: string; body: Buffer }>;
export function publicGet(options?: { send?: Send; resolve?: Resolve; largest?: number; pause?: (ms: number) => Promise<void> }): PublicGet;
export function isPublicAddress(address: string): boolean;
export function guardedLookup(resolve: Resolve): import("node:net").LookupFunction;
// scripts/refused.ts
export function refusedHost(hostname: string): boolean;
// scripts/robots.ts
export function allowedByRobots(robotsTxt: string, pathAndQuery: string, agent: string): boolean;
// src/lib/events/types.ts, and `details?: true` in MergedEvent
export interface Detail {
  description?: string;
  price?: { kind: "free" | "paid"; amount?: number; currency?: string };
}
```

**What it must do**

*Addresses*

- Only `https`, no user or password in the address, no port but the default.
- The host is compared without a trailing dot. The brackets of an IPv6 literal are taken off before
  `net.isIP` and `isPublicAddress`: `new URL` keeps them, and `https.get` calls no `lookup` for a
  literal. An IP literal that is not public is `Refused` before anything is sent.
- A name is refused when **any** of its addresses is not public. `guardedLookup` answers both forms
  that Node asks for: with `all: true` a list, else one address and its family.
- The default `send` uses `node:https` with `guardedLookup` and no shared agent, so that the address
  that was checked is the one connected to. It sends `accept-encoding: identity`; an answer with
  another `content-encoding` is rejected.
- Not public: the private, loopback, link-local, carrier-grade NAT, documentation, benchmarking,
  multicast, reserved and unspecified ranges of IPv4 and IPv6, unique local, and the IPv6 forms that
  carry an IPv4 address (mapped, `64:ff9b::/96`, `2002::/16`). Use `net.BlockList`.

*Refused sites*

- `refusedHost`, with subdomains: `meetup.com`, `luma.com`, `lu.ma`, `infosec-conferences.com`,
  `gdg.community.dev`, `startupgrind.com`, `aitinkerers.org`, `startit.rs`, `ethereum.org`,
  `guerrillabuzz.com`, `online.marketing`, `cryptonomads.org`, `therecursive.com`, `fi.co`,
  `dev.events`, and every `eventbrite.` domain. A comment names `docs/sources.md`.

*Robots*

- Before a page, `/robots.txt` of its host is read once per `publicGet` instance. It follows up to
  five redirects under the address rules, without a robots check of its own, and its rules count for
  the host first asked. A 4xx answer allows everything; a 5xx, a timeout or no answer refuses the
  host for this instance. Of a longer file the first 1 MB counts (RFC 9309).
- The group of `event-list-reader` wins over `*`. The longest matching rule wins, `Allow` on a tie.
  `*` and `$` work. The path includes the query. No regular expression is built from the file.
- The agent is sent as `event-list-reader/1.0`.

*Limits*

- A page follows at most three redirects, and each target passes every rule again, robots too.
- One request a second to one host, as in `politeGet`. 15 s for a request.
- A body is read up to `largest` (1 000 000 by default): the first bytes are returned and the
  connection is closed.

## Scenarios

| Id | Kind | Given / When / Then | Proof |
| --- | --- | --- | --- |
| S1 | happy | Given a public host that allows it, when its page is read, then the body, the type and the final address come back | test `reads a page of a public host` (red at Step 2) |
| S2 | negative | Given `http://…`, a user, a port, `https://127.0.0.1/`, `https://0x7f.1/`, `https://[::1]/`, `https://[::ffff:127.0.0.1]/`, `https://[fd00::1]/`, when read, then `Refused` and nothing is sent | test `refuses an address before it asks` (red at Step 2) |
| S3 | negative | Given a `resolve` that gives a public and a private address, when the lookup rule is called with `all: true` and `all: false`, then both fail; with public ones they answer a list and one address | test `answers a lookup in both forms` (red at Step 2) |
| S4 | negative | Given a redirect to `https://169.254.169.254/`, `https://[::1]/` or `https://www.meetup.com/`, when read, then `Refused` | test `checks every redirect again` (red at Step 2) |
| S5 | negative | Given four redirects, then it rejects; given a body over the limit, then the first bytes come and no more are read | test `stops at its limits` (red at Step 2) |
| S6 | interaction | Given `robots.txt` with a group for `*` and one for our agent, `Allow` inside a `Disallow`, `*`, `$`, a redirected file, a 503 and a 404, then each case is obeyed as written above | test `obeys robots.txt` (red at Step 2) |
| S7 | negative | Given a `robots.txt` of a megabyte of `*` patterns, when a path is checked, then it answers within a second | test `checks a hostile robots.txt at once` (red at Step 2) |
| S8 | negative | Given each address range above and its IPv6 forms, then `isPublicAddress` is false, and true for `1.1.1.1` | test `knows the addresses that lead inside` (red at Step 2) |
| S9 | interaction | Given the default `send` and a `resolve` that gives `127.0.0.1`, when `https://example.com/` is read, then `Refused` and no connection | test `the default connection checks the address` (red at Step 2) |
| S10 | negative | Given each refused domain, a subdomain and the dotted form, then refused; `notmeetup.com` is not | test `knows the refused sites` (red at Step 2) |

## Steps

- [ ] **Step 1: Write the failing tests** of S1–S10 in the three test files, with a `send` and a
  `resolve` of the test (S9 uses the default `send`).
- [ ] **Step 2: Run them and see them fail.** `npm test -- public-get refused robots`. Expected:
  fails, the modules do not exist.
- [ ] **Step 3: Implement** the three modules and the types as above.
- [ ] **Step 4: Run them and see them pass.** `npm test && npm run typecheck && npm run lint`.
  Expected: all pass.
- [ ] **Step 5: Commit.**

  ```bash
  git add scripts/public-get.ts scripts/public-get.test.ts scripts/refused.ts scripts/refused.test.ts scripts/robots.ts scripts/robots.test.ts src/lib/events/types.ts
  git commit -m "feat(details): read public pages within limits"
  ```

## Verify

```bash
npm test && npm run typecheck && npm run lint
```

Expected: exit 0; proves S1–S10.

## Done when

- A public page is read and each rule above refuses what it names (S1–S10).
