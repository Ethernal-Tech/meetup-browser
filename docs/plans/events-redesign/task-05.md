# Task 05 — Four open data sources

**Goal:** Read ccfddl, databio, the robotics list and the ethereum.org editions; their events show
only once the AI has answered for them. The index's facts give each format.

**Estimate:** 3 h. **Branch:** `feat/05-open-sources`.
**PR title:** `feat(sources): read ccfddl, databio, robotics and ethereum.org`.

**Touches:**

- Create: `src/lib/sources/ccfddl.ts`, `databio.ts`, `robotics.ts`, `ethereum.ts`,
  `open-data.test.ts`
- Modify: `src/lib/sources/catalog.ts`, `scripts/read-sources.ts`, `read-sources.test.ts`,
  `scripts/topics.ts`, `topics.test.ts`, `docs/sources.md`, `README.md`,
  `src/lib/sources/owasp.ts` (share its YAML options)

**Interfaces:**

- Consumes: `gather`, `keysOf`, `placeOf`, `countryCode`; `topics` of task 04.
- Produces: source ids `ccfddl`, `databio`, `robotics`, `ethereum`, after `dev-events`;
  `heldUntilSorted` holding all four; `readCcfddl(yaml)`, `readDatabio(jsons)`,
  `readRobotics(jsons)`, `readEthereum(json)`, each `: Reading`.

- All are `conference`. A row without a full start day is left out without a problem line when its
  date is missing, `TBD`, `""` or a month only; a date that is there but unreadable is a problem.
- ccfddl: years from this one on; title `<title> <year>`; `date` such as `February 4-7, 2021`,
  `May 31-June 2, 2023`, `June 28 - July 1, 2021`, `January 21-24 (in-person) and 27-28 (virtual),
  2025` (first range). Month names in any case, short or with a dot (`Jan 6 - 8, 2027`,
  `FEBRUARY 23-25, 2027`, `Sep. 14-18, 2026`), spaces around the dash, an optional comma before the
  year (`November 22-26 2026`), the first range when "and" follows (`October 4-6 and 14-15, 2027`),
  text in brackets ignored (`December 6-9, 2027 (To be confirmed)`). `place`: `Virtual`/`Online` is
  online; `(Hybrid)`, `and Online` or `/ Online` hybrid; the last comma part is the country. Topic
  hints from `sub`: `AI` ai, `SE` software, `SC` security.
- The YAML is parsed with the options of `readOwasp` (`schema: "failsafe"`, `logLevel: "error"`,
  `uniqueKeys: false`), shared from one helper.
- databio: this year and next; `location` ending in two capitals that are a US state is `US`.
- robotics: `conf<year>.json` of this year and next; an end before the start is left out as an end.
- databio and robotics, per year: an error message that starts with `HTTP 404 ` means no such year;
  any other failure of one year makes the reading `partial`; all years failing is an `Error`.
- `README.md` says that events of the new open sources wait for the AI.
- ethereum: `type` `hackathon` and `popup` are left out; `online: true` is online; hint `blockchain`.
- Credits: MIT (ccfddl, ethereum), CC BY 4.0 (databio), GPL-3.0 (robotics), each with its licence
  link, checked by opening the repository before writing.
- `withTopics`: an event not remembered whose sources are all in `heldUntilSorted` gets `topics: []`.

## Scenarios

| Id | Kind | Given / When / Then | Proof |
| --- | --- | --- | --- |
| S1 | happy | Given a row of each source in its real form, then an event with day, place and link comes out | test `reads a conference of each open source` (red at Step 2) |
| S2 | happy | Given every date form written in the rules, then the first and last day are right | test `reads the written ranges` (red at Step 2) |
| S7 | negative | Given a YAML with very many keys in one map, and one that makes the parser warn, then it ends quickly and prints nothing | test `a hostile list is read quietly` (red at Step 2) |
| S3 | negative | Given `TBD`, `2027-03`, `""`, `February 30, 2027`, then no event, and only the last is a problem | test `a date that is none` (red at Step 2) |
| S4 | negative | Given a title with markup, a `javascript:` link and a 100,000-character place, then the row is refused or plain text, at once | test `hostile rows do not stop the others` (red at Step 2) |
| S5 | interaction | Given an event listed by `databio` and `confs-tech`, then it shows before the AI answers; by `databio` alone, it does not | test `new sources wait for their topics` (red at Step 2) |
| S6 | negative | Given one year answers 404, then the source is read from the other; given 500, then the reading is also `partial` | test `a year that is not there yet` (red at Step 2) |

## Steps

- [ ] **Step 1: Write the failing tests** of the table, with rows copied from each real file.
- [ ] **Step 2: See them fail.** `npx vitest run src/lib/sources scripts`.
- [ ] **Step 3: Implement** the four readers. Ranges are parsed without a regular expression that
  can backtrack on a long text; check the length first.
- [ ] **Step 4: Register** them in `catalog.ts` and `read-sources.ts`, and add `heldUntilSorted`.
- [ ] **Step 5: Add their rows** to `docs/sources.md`, and note that ethereum.org is read from its
  repository only.
- [ ] **Step 6: Read the real sources.** `npm run sources:check`. Expected: a line with events to
  come for each of the four.
- [ ] **Step 7: See everything pass.** `npm test && npm run typecheck && npm run lint && npm run e2e`.
- [ ] **Step 8: Commit.**

  ```bash
  git add src/lib/sources scripts docs/sources.md README.md
  git commit -m "feat(sources): read ccfddl, databio, robotics and ethereum.org"
  ```

## Verify

```bash
npm test && npm run typecheck && npm run lint && npm run e2e && npm run sources:check
```

Expected: all pass, four new sources listed; proves S1–S7.

## Done when

- The four sources are read and credited (S1, S2, S6).
- Bad rows cost only themselves, and unsorted new events stay hidden (S3, S4, S5, S7).
