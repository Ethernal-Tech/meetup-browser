# Library of free books — review log

Deviations from the spec, critic findings, owner actions and execution notes for this plan.

## Critic brief

`core:plan-critic` reviews this plan once. It reads the spec, `index.md`, every `task-NN.md` and this
file. Weigh most: the pace and the terms of the three sources, a library that empties itself or grows
stale without saying so, hostile input, and whether the three tasks can be built as written against
the code of `main`. The chatbot work (`docs/plans/chatbot`) goes on beside this and also changes the
events page.

## Planned deviations from the spec

| # | Spec | Plan | Why |
| --- | --- | --- | --- |
| 1 | "Sources": the Open Textbook Library is read one page a second | one request in 120 seconds | its `robots.txt` asks for it. Approved by the owner, 27 December 2026 |
| 2 | "The books are read once a week" | textbooks 25 pages a day, a round in about 9 days; the two others weekly | 207 pages at that pace are about 7 hours, more than one job may run. Approved by the owner, 27 December 2026 |
| 3 | "Order": reading the book sources is one pull request | two (tasks 01 and 02) | smaller reviews |
| 4 | OpenStax: "to be read before its reader is written" | read: facts and links only, no description and no cover | its terms reserve other text and covers |
| 5 | "Tests": `npm run sources:check` shows what each source gives | the books are counted by `npm run books` | a check cannot wait 120 seconds a page |
| 6 | "Two tabs under the title" | from `sm` up the tabs stand in the header row beside the name; on a phone on a line of their own | a row of its own would push the events table below what its test allows |

Also: the conversation of the chat panel ends when the visitor switches tabs; the key stays.

## Owner actions

- [ ] Accept or correct the estimates in `index.md`.
- [ ] Merge the chat panel (PR 26) before task 03 starts.
- [ ] After task 01 is merged: start `books.yml` once by hand, or wait for the night.
- [ ] About ten days later: look at the library and name the books to leave out.
- [ ] The calendar export of the chat plan names the site: whichever merges second uses `siteName`.

## Critic findings

One pass of `core:plan-critic`, 27 December 2026. Verdict: "Parallel plan: agree".

| # | Severity | File | Finding | Decision |
| --- | --- | --- | --- | --- |
| 1 | blocker | task 03 | Filters of one tab carry into the other | accepted: first state only from the page's own path |
| 2 | major | task 03 | A tab row breaks `the table starts high` | accepted: tabs in the header row (deviation 6) |
| 3 | major | task 03 | Collides with PR 26, which moves `linkOf` | accepted: after PR 26, new path |
| 4 | major | task 01 | One odd answer empties the library | accepted: half guard, two rounds before a drop |
| 5 | major | task 02 | OpenStax `page` always `null` | accepted: `meta.slug` (seen live) |
| 6 | major | task 02 | Mathematics books become software books | accepted |
| 7 | major | task 02 | An equal title merges different books | accepted: same host needed |
| 8 | major | task 02 | `mergeBooks` cannot drop an excluded group | accepted: takes the excluded ids |
| 9 | major | task 02 | A half-read source passes the guard | accepted: any failed part keeps the file |
| 10 | major | task 01 | Publishing cannot be tested | accepted: `writeBooks` |
| 11 | major | task 01 | Remembered books published unchecked | accepted: checked again |
| 12 | major | index, 01, 03 | The library can go stale silently | accepted: `readAt`, warnings, "Updated" |
| 13 | major | index | Ids can repeat | accepted: keys named, unique |
| 14 | major | review | `sources:check` not extended, not recorded | accepted: deviation 5 |
| 15 | minor | task 01 | 120 s not held across runs | accepted |
| 16 | minor | task 01 | A slow night is lost | accepted: 55 minutes, limit 90 |
| 17 | minor | task 01 | `BOOKS_PAGES=0` undefined | accepted |
| 18 | minor | task 01 | Entities not decoded | accepted |
| 19 | minor | task 02 | Real lines differ from the rule | accepted |
| 20 | minor | task 03 | Description too long | accepted: full text given |
| 21 | minor | task 01 | `docs/sources.md` contradicts itself | accepted |
| 22 | minor | task 03 | Conversation and key on a tab switch | accepted: `next/link`; noted above |

## Execution deviations

Not kept here: each task's deviations live in `deviations/task-NN.md`, written by the executing
session.
