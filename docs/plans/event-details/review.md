# Event details — review log

## Critic brief

`core:plan-critic` reviews this plan once. It reads the spec
(`docs/superpowers/specs/2026-12-26-ascent-details-library-design.md`, "Event details"),
`index.md`, every `task-NN.md` and this file. Weigh in particular: the reader runs in CI and takes
addresses from other people's lists; a wrong price is named as a failure.

## Planned deviations from the spec

| # | Spec | Plan | Why |
| --- | --- | --- | --- |
| 1 | a page is read once | read again after 30 days | a price and a description change, and a stale price is a wrong one |
| 2 | "Free" when every offer is 0, an amount when exactly one | an amount only for "Paid" | "Free" needs no amount |
| 3 | the price of a page | stands in the panel only, not in the price column of the list | the column would be nearly empty |

## Owner actions

- [ ] Accept or correct the estimates in `index.md`.

## Critic findings

| # | Severity | File and step | Finding | Decision |
| --- | --- | --- | --- | --- |
| 1 | blocker | 01 | IPv6 literal gets past the guard | accepted: brackets stripped, S2 and S4 name the addresses |
| 2 | blocker | 02 | event data shared by several events of one day | accepted: one object of the day, no other title on address and day |
| 3 | blocker | 02 | opt-out waits for the cache | accepted: `refusedHost` asked before cached facts are used |
| 4 | major | 02 | "readable price" undefined | accepted: exact rule, aggregate never `free` |
| 5 | major | 01 | nothing proves the default connection checks | accepted: S3 and S9 rewritten |
| 6 | major | 02 | refused addresses use up the page limit | accepted: left out before the queue |
| 7 | major | 01 | robots rules underspecified | accepted: redirects, size, groups, matching stated |
| 8 | major | 01 | refused domains left to the implementer | accepted: listed, S10 added |
| 9 | major | 03 | shared address opens nothing on another page | accepted: looked up in all loaded events |
| 10 | major | 03 | fixtures have no real ids | accepted: `e2e/support/events.ts` in Touches |
| 11 | major | 03 | a test that passes before the code | accepted: opens a real panel first |
| 12 | major | 02 | the guard around the details is untested | accepted: `detailsOrNone` |
| 13 | major | 02 | a weak parser would pass | accepted: S2 added, shares expected in Step 5 |
| 14 | major | 02 | the live step outlasts a command | accepted: in the background |
| 15 | minor | 01 | a large page gave nothing | accepted: the first bytes are read |
| 16 | minor | 02 | cached texts not checked again | accepted |
| 17 | minor | 01, 02 | charset and encoding | accepted |
| 18 | minor | 03 | two history steps a panel | accepted: `history.back()` |
| 19 | minor | 03 | file loaded for events without an entry | accepted |
| 20 | minor | 02 | `sources.md` would contradict itself | accepted |
| 21 | minor | 02 | two signatures missing | accepted |
| 22 | minor | index | tasks 02 and 03 can run together | accepted: types in 01, one wave |
| 23 | minor | index | done-when not checkable | accepted |

## Execution deviations

Each task's deviations live in `deviations/task-NN.md`.
