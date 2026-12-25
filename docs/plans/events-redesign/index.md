# Events redesign — implementation plan

> **For agentic workers:** run this plan with `/core:execute docs/plans/events-redesign`. Implementers
> and reviewers receive this index plus their own `task-NN.md` only. Steps use checkbox (`- [ ]`)
> syntax; only the executing session ticks them.

**Goal:** The list has its filters in the column headers, a theme choice, map links, grouped topics
with domain topics, and six new sources, among them a hand-checked list for Serbia.

**Architecture:** A static Next.js export. Filtering, sorting and the address are pure functions in
`src/lib/events/` with Vitest tests; components only present them. Sources are read by
`npm run data` on GitHub: one reader per source in `src/lib/sources/`, each passing rows through
`gather` and `newEvent`. Gemini names topics once per event, kept in `scripts/topics.json`. Browser
behaviour is tested with Playwright on the exported site with made-up events.

**Tech stack:** Node 22.x, Next 16.5.3, React 19.3.1, Tailwind 4.3.5, TypeScript 6.0.3, Vitest 5.1.2,
Playwright 1.66.1, `yaml` 2.9.1.

**Spec:** `docs/superpowers/specs/2026-12-25-events-redesign-design.md`.

## Global constraints

- Every text of a source is hostile input: it reaches the page only as text, its address only when
  `http` or `https`, and a log only through `quoted()`. `react/no-danger` stays on.
- The content security policy of `scripts/policy.mjs` is not loosened. It allows inline scripts only
  when the Next build wrote them.
- No new runtime dependency and no server. `npm test` never uses the network.
- Code, comments, page text and documents are in English, in the style of the file at hand.
- Every new source gets its licence in `src/lib/sources/catalog.ts` and a row in `docs/sources.md`.
  A source is read only as the spec names it.
- Conventional commits. One task is one pull request. The repository is public: no internal notes
  about the owner's company in files, commits or pull requests.
- Pushes and merges wait for the owner.
- Before each commit: `npm test && npm run typecheck && npm run lint`.

## Facts verified while planning (25 December 2026)

| Fact | Result | Source |
| --- | --- | --- |
| Inline scripts | `hashesOf` throws on any inline script the build did not write | `scripts/policy-hashes.mjs` |
| Unsorted events | `topics: []` is hidden, `topics: null` is shown | `matcher` in `src/lib/events/list.ts` |
| Keywords and tags | give topics to events the AI has not answered for | `withTopics` in `scripts/topics.ts` |
| A source with no event | counts as broken | `readSources` in `scripts/read-sources.ts` |
| Workflow check of topics | at most 3 per event, ids `^[a-z-]{1,20}$` | `.github/workflows/site.yml`, job `remember` |
| Venue | no reader fills it | `src/lib/sources/` |
| ccfddl | YAML list of series `{title, sub, confs: [{year, link, date, place}]}`; `date` is free text or `TBD`; `place` is one string, `Virtual` for online; about 715,000 characters; MIT | https://ccfddl.com/conference/allconf.yml |
| databio | `GET /conferences?year=YYYY` gives `{name, full_name?, year, location, start_date?, end_date?, link, id}`; CC BY 4.0; asks to use the API | https://conferences.databio.org/openapi.json |
| Robotics list | array of `{shortName, name, start, end, city, country, link, type}`; missing values are `""`; country is a name | https://raw.githubusercontent.com/torydebra/AwesomeRoboticsConferencesAndSchoolsList/HEAD/www/data/conf2027.json |
| ethereum.org editions | array of `{title, link, startDate, endDate, city?, country?, online?, type?}`; some dates are a month only; MIT repository | https://raw.githubusercontent.com/ethereum/ethereum-org-website/master/src/data/events/editions.json |
| EU RSS | `cinea`, `eic`, `energy` `.ec.europa.eu` and `www.clean-hydrogen.europa.eu` at `/node/4/rss_en`; items have no event date or place; the energy feed links to `energy-poverty.ec.europa.eu` | the feeds |
| EU item pages | dates are one text range, such as `Tuesday 16 March 2027, 09:00 - Wednesday 17 March 2027, 18:00 (CET)` or `22 February 2027 – 24 February 2027 \| Vilnius, Lithuania`; class names not seen | one item page of each feed |

## Review focus

1. **An old or hand-made address.** `city=`, `organizer=`, `sort=organizer`, `sort=provider`,
   repeated `where=`, unknown topic ids (task 01).
2. **A source changes its form.** A page or file without dates gives problems, not wrong days
   (tasks 05, 06).
3. **Re-sorting.** While `topics.json` is being filled again, events once hidden show as
   "No topic yet", and domain filters are nearly empty for some days (task 04).
4. **A range that ends before it starts, or a month without a day** (tasks 01, 05).
5. **Widths between 1024 and 1279 px.** Filters must stay reachable (task 02).

## Shared interfaces

| Name | Value or signature | Produced by | Used by |
| --- | --- | --- | --- |
| `Query.where` | `("online" \| "region" \| "europe")[]`, repeated `where=` in the address; adds up with `selected.country` | 01 | 02 |
| `menuFacets` | `facets` without `city` and `organizer`, in `query.ts` | 01 | 02 |
| `facetOptions` | as today; lists every topic and format, with 0 | 01 | 02, 04 |
| `placeOptions` | `(events, query, clock): Option[]` in `list.ts` | 01 | 02 |
| `removals` | `(events, query, clock): { label: string; next: Partial<Query>; count: number }[]` | 01 | 02 |
| `dateProblem` | `(query, today): "to-before-from" \| "past-dates" \| null` | 01 | 02 |
| `clearedQuery` | `(query): Query`, keeps `sort`, `descending`, `size` | 01 | 02 |
| `sortWords` | `Record<Sort, [ascending: string, descending: string]>` in `labels.ts` | 01 | 02 |
| `ColumnMenu`, `FilterPanel` | `src/components/events/column-menu.tsx`, `filter-panel.tsx`, both drawn from `filter-groups.ts` | 02 | 04 |
| `topicGroups`, `groupOf` | `topicGroups: Record<"technology" \| "domain" \| "business", { name, topics }>`, `groupOf(id: TopicId)`; `topics` stays the flat record | 04 | 05, 06, 07 |
| `heldUntilSorted` | `ReadonlySet<SourceId>` in `catalog.ts`; read by `withTopics` | 05 | 06 |

## Tasks

| # | Task | PR title | Estimate | Impl. | Review | Depends | Wave |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 01 | Filter logic | `feat(filters): let places add up and keep every choice in sight` | 1.5 | sonnet | sonnet | – | 1 |
| 02 | Header filters, panel, cards, states | `feat(table): move the filters into the column headers` | 4 | sonnet | sonnet | 01 | 2 |
| 03 | Theme and map links | `feat(shell): choose a theme and open places in Google Maps` | 1.5 | sonnet | sonnet | 02 | 3 |
| 04 | Topic groups and domain topics | `feat(topics): group the topics and add the domains` | 2.5 | sonnet | sonnet | 02 | 3 |
| 05 | Four open data sources | `feat(sources): read ccfddl, databio, robotics and ethereum.org` | 3 | sonnet | sonnet | 04 | 4 |
| 06 | EU agency feeds | `feat(sources): read the events of EU agencies` | 2 | sonnet | sonnet | 05 | 5 |
| 07 | Our list for Serbia | `feat(sources): add our own list of local events` | 1.5 | sonnet | sonnet | 06 | 6 |

Estimates are the time of one engineer working with Claude, from the start of a task to its PR,
written before the tasks start: 16 h.

No budget: the repository has no earlier plan with measured waves.

### Order and waves

Dependencies: 01 → 02 → 03; 02 → 04 → 05 → 06 → 07.

Wave 2 follows 01 because it draws its functions. Wave 3 runs 03 and 04 together: 03 touches the
shell, the theme and the Place cell, 04 the topics and their menus, each with its own e2e file.
05 to 07 follow one another: all three edit `catalog.ts`, `read-sources.ts` and `docs/sources.md`.

Shared files: this index and `review.md`.

Max parallel: 2 (only wave 3 has two tasks).

Pre-review: on

Task format: v2

## Workflow

`/core:execute` runs each task: worktree, round 0, implementer, review, verify, PR and merge order.
This plan departs from it only as listed: no journal fragments, the repository keeps none.

## Plan done when

- At 1280 x 800 the first row starts higher than 400 px, and only tabs, search, two shortcuts and
  active chips stand between the heading and the table.
- At 390 px every filter is reachable through the panel, with no sideways scroll.
- "AI events in Serbia or nearby in the next month" and "cybersecurity conferences in Germany" each
  take at most four actions, typing in the search counting as one.
- `npm test`, `npm run e2e`, `npm run typecheck`, `npm run lint` pass, and `npm run sources:check`
  reads every source.
- All seven pull requests are merged.
