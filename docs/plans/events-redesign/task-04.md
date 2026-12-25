# Task 04 — Topic groups and domain topics

**Goal:** Topics come in three groups that narrow each other, with the new domain topics, which only
the AI gives and only to events with a digital angle.

**Estimate:** 2.5 h. **Branch:** `feat/04-topic-groups`.
**PR title:** `feat(topics): group the topics and add the domains`.

**Touches:**

- Modify: `src/lib/events/topics.ts`, `keywords.ts`, `keywords.test.ts`, `list.ts`, `list.test.ts`,
  `src/lib/sources/tags.ts`, `src/lib/ai/sort.ts`, `sort.test.ts`, `scripts/topics.ts`,
  `topics.test.ts`, `scripts/topics.json`, `.github/workflows/site.yml`,
  `src/components/events/column-menu.tsx`, `filter-panel.tsx`, `filter-menu.tsx`,
  `src/lib/site.ts`, `README.md`
- Create: `e2e/topics.spec.ts`

**Interfaces:**

- Consumes: `facetOptions` (01), `ColumnMenu`, `FilterPanel` (02).
- Produces: `topicGroups`, `groupOf`; `Option.group?: string` for topic options.

| Group | Ids and names |
| --- | --- |
| Technology | `software`, `ai`, `ai-coding`, `blockchain`, `security`, `cloud`, `design` as today; `robotics` "Robotics & physical AI" |
| Domain | `fintech` "Fintech"; `health` "Health"; `energy` "Green energy"; `climate` "Climate & environment"; `industry` "Industry"; `compliance` "Regulation & compliance"; `supply-chain` "Supply chain & traceability"; `identity` "Digital identity & e-government" |
| Business | `marketing`, `sales`, `startups`, `leadership`, `networking` as today |

- Matching: chosen topics of one group add up; every group with a choice must match. An event with
  `topics: null` passes only when `-` is chosen. Counts of a value leave out its own group's choices
  and keep the others.
- An id that is not an own key of `topics` (`Object.hasOwn`) belongs to no group and matches no
  event: alone it lists nothing, beside known ids it changes nothing.
- Keywords and source tags never give a domain topic, `fintech` included, and `withTopics` drops
  domain topics from an event the AI has not answered for, those of our own list and of cached
  readings too. `robotics` gets keywords and tags.
- The AI prompt says: `A topic of the domain group counts only when the event is about digital
  technology or software in that domain. A medical, environmental or industrial event without that
  gets no topic of that group.` Up to four topics, in the prompt, the schema text and `read`.
- Job `remember` allows `length <= 4`.
- `scripts/topics.json` becomes `{}`, so every event is asked about again.
- Menus show the group names as headings.

## Scenarios

| Id | Kind | Given / When / Then | Proof |
| --- | --- | --- | --- |
| S1 | happy | Given events health+ai, health only and ai only, when the old link `?topic=health&topic=ai` is opened, then only the first is listed | test `groups of topics narrow each other` (red at Step 2) |
| S7 | negative | Given `?topic=toString` and `?topic=nonsense&topic=ai`, then nothing, and the AI events | test `an unknown topic matches nothing` (red at Step 2) |
| S2 | happy | When the Topics menu opens, then three headings are there | test `topics stand in groups` (red at Step 2) |
| S3 | negative | Given an unsorted event titled "Hospital banking congress", then it gets no `health` and no `fintech` | test `keywords give no domain` (red at Step 2) |
| S4 | negative | Given an AI answer with five topics and one unknown, then four known are kept | test `an answer is cut to four topics` (red at Step 2) |
| S5 | interaction | Given a `topics.json` with four topics for an event, then `readTopics` and the workflow's `jq` both take it | live: the `jq` program of job `remember` run on a sample file → exit 0 |
| S6 | interaction | Given "Include them" on the notice, then events with no topic show beside the grouped choice | test `unsorted events join a grouped choice` in `e2e/topics.spec.ts` (green before, must stay green) |

## Steps

- [ ] **Step 1: Write the failing tests** of the table.
- [ ] **Step 2: See them fail.** `npm test` and `npx playwright test e2e/topics.spec.ts`. Expected:
  the tests marked red fail.
- [ ] **Step 3: Implement** `topics.ts`, keywords, tags and matching.
- [ ] **Step 4: Implement** the prompt, the limit of four and the workflow check.
- [ ] **Step 5: Draw the groups** in the menus, empty `scripts/topics.json` to `{}`, update the
  description in `site.ts` and `README.md`.
- [ ] **Step 6: Run the workflow's check** on `{"a": ["ai","health","energy","supply-chain"]}` with
  the `jq` program copied from `site.yml`. Expected: exit 0, and exit 1 with a fifth topic.
- [ ] **Step 7: See everything pass.** `npm test && npm run typecheck && npm run lint && npm run e2e`.
- [ ] **Step 8: Commit.**

  ```bash
  git add src scripts .github e2e README.md
  git commit -m "feat(topics): group the topics and add the domains"
  ```

## Verify

```bash
npm test && npm run typecheck && npm run lint && npm run e2e
```

Expected: all pass; proves S1–S4, S6, S7. Step 6 proves S5.

## Done when

- Domain and technology together give their overlap, and odd addresses are safe (S1, S2, S6, S7).
- Only the AI gives a domain topic, four at most, and the workflow takes it (S3, S4, S5).
