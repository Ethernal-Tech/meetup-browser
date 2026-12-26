# Event details — implementation plan

> **For agentic workers:** run this plan with `/core:execute docs/plans/event-details`. Implementers
> and reviewers receive this index plus their own `task-NN.md` only. Steps use checkbox (`- [ ]`)
> syntax; only the executing session ticks them.

**Goal:** A visitor opens a panel with the details of an event without leaving the site. What the
organizer's page says about itself (a short description, a price) is read once a day by the job
that reads the sources.

**Architecture:** A guarded reader of public pages (`scripts/public-get.ts`) refuses private
addresses, refused sites and what `robots.txt` forbids. `scripts/details.ts` turns a page into
facts, remembers them in the cache of the job and publishes `public/data/details.json`. The browser
loads that file when the first panel is opened. Rules are pure functions with tests that use no
network.

**Tech stack:** Node 22, TypeScript, Next.js static export, React 19, Vitest, Playwright. No new
dependency.

**Spec:** `docs/superpowers/specs/2026-12-26-ascent-details-library-design.md`, "Event details".
The library of that spec is a later plan.

## Global constraints

- No new runtime dependency. Do not change `package-lock.json`.
- Tests never use the network and never resolve a name.
- What a page says is data: it is never rendered as HTML, never run, never passed to a command, and
  a value of it in a log goes through `quoted`.
- No regular expression over a whole page: one can take minutes on a hostile page. Split and search
  as `scripts/links.ts` does.
- The repository is public: nothing about the owner's company or plans goes into it.
- Conventional commits with a lowercase scope. Pushes of task branches and draft PRs are part of the
  run; merges are the owner's.

## Facts verified while planning (26 December 2026)

| Fact | Result | Source |
| --- | --- | --- |
| `https.get` with a `lookup` option | calls it for a host name, not for an IP address in the URL | run with Node 26.10; task 01 pins it on Node 22 |
| `net.BlockList` with an IPv4 subnet | also blocks the IPv4-mapped IPv6 form | the same run |
| Published events with a price today | none | `public/data/events.json` of the live site |
| 59 conference pages | 49 with a description in the head, 22 with structured event data, 9 with a price | one page per site, read once |
| The job that reads saves `.data/` in its cache | also after a failure | `.github/workflows/site.yml` |
| Content security policy of the pages | `connect-src 'self'` and Google, so a file of our own loads | `scripts/policy.mjs` |

## Review focus

1. **An address that leads inside.** An IP address in the URL, a name that resolves to a private
   address, a redirect to one, an IPv4-mapped IPv6 address (task 01).
2. **A wrong price.** A template offer of 0 beside real ones, a price range, a price without a
   currency, structured data of last year's edition (task 02).
3. **One page, many events.** The description of one event shown under another (task 02).
4. **A hostile page.** Megabytes without a closing tag, deeply nested JSON, markup or invisible
   characters in a description (tasks 01, 02).
5. **The panel and the address.** A shared link to an event that is gone, the back button, opening a
   panel on page 3 of the list (task 03).

## Shared interfaces

| Name | Value or signature | Produced by | Used by |
| --- | --- | --- | --- |
| `PublicGet` in `scripts/public-get.ts` | `(address: string) => Promise<{ url: string; type: string; body: Buffer }>`, rejects with `Refused` or `HttpError` (`status: number`) | 01 | 02 |
| `publicGet` | `(options?: { send?: Send; resolve?: Resolve; largest?: number; pause?: (ms: number) => Promise<void> }) => PublicGet` | 01 | 02 |
| `refusedHost` in `scripts/refused.ts` | `(hostname: string) => boolean` | 01 | 02 |
| `Detail` in `src/lib/events/types.ts` | `{ description?: string; price?: { kind: "free" \| "paid"; amount?: number; currency?: string } }` | 01 | 02, 03 |
| `MergedEvent.details` | `details?: true`, set when `details.json` has an entry for the event | 01 | 02, 03 |
| `public/data/details.json` | `{ "readAt": string, "events": { "<event id>": Detail } }` | 02 | 03 |

## Tasks

One task = one branch = one PR = one boundary. Branch `feat/details-NN-slug`.

| # | Task | PR title | Estimate | Impl. | Review | Depends | Wave |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 01 | Read a public page safely | `feat(details): read public pages within limits` | 2.5 h | sonnet | opus | – | 1 |
| 02 | Facts of the organizers' pages | `feat(details): publish what organizers say of their events` | 3.5 h | sonnet | sonnet | 01 | 2 |
| 03 | The panel | `feat(table): show the details of an event in a panel` | 3 h | sonnet | sonnet | 01 | 2 |

Estimates are the time of one engineer working with Claude, from the start of a task to its PR,
written before the tasks start: 9 h.

No budget: the plan `events-redesign` has no wave line with a plan total.

### Order and waves

Dependencies: 01 → 02 and 01 → 03.

Wave 1: 01. Wave 2: 02 and 03: one writes `scripts/`, the other `src/components` and `e2e/`; both
rely only on the types of 01 and on the form of `details.json` above.

Shared files: `docs/efficiency/journal.d/*`; this index and `review.md`.

Max parallel: 2 (the two tasks of wave 2).

Pre-review: on

Task format: v2

A plan for a chatbot (`docs/plans/chatbot`, another branch) also changes the page of the events.
Whichever merges second merges `main` first.

## Workflow

`/core:execute` runs each task. This plan departs from it in nothing.

## Plan done when

- The three PRs are merged by the owner.
- After the first run of the workflow on `main` that follows the merge of task 02,
  `curl -sf https://ethernal-tech.github.io/meetup-browser/data/details.json | jq '.events | length'`
  prints a number above 0, and such an event opens a panel that shows its entry.
