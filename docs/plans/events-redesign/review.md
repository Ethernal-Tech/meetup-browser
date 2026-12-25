# Events redesign — review log

Deviations from the spec, critic findings, owner actions and execution notes for this plan.

## Critic brief

`core:plan-critic` reviews this plan once, after every task file is written and before execution. It
reads the spec, `index.md`, every `task-NN.md` and this file. Weigh specially: hostile input of the
new readers, and whether old shared addresses keep working.

## Planned deviations from the spec

| # | Spec | Plan | Why |
| --- | --- | --- | --- |
| 1 | Four pull requests | Seven: the filters are split into logic and view, the sources into three | One task must fit one implementer and one review |

Old addresses that now list other events, as the spec decides: `where=online&country=DE` gives online
or German events, not online events in Germany; `topic=ai&topic=startups` gives events with both, not
either.

The owner chose while planning that entries of our own list show at once, and the AI may hide them.
The spec says so too now.

## Owner actions

- [ ] Accept or correct the estimates in `index.md`.
- [ ] Say when the branch with the spec and this plan is pushed and merged, before execution.
- [ ] Check the entries of the local list (task 07).

## Critic findings

Filled after the critic pass: every finding with its decision.

| # | Severity | File and step | Finding | Decision |
| --- | --- | --- | --- | --- |
| 1 | blocker | task 06, date rule | The first date in an EU page is often the last day or a deadline | Accepted: only the `When` value or the header line |
| 2 | blocker | task 07, `combine.ts` | The half rule keeps removed entries; our list disables the "no source" guard | Accepted: both rules and a test |
| 3 | major | task 01, e2e | Two tests sort by what goes | Accepted: in Touches and Step 1 |
| 4 | major | tasks 03, 04 | A second link in the row breaks a test neither lists | Accepted: task 02 narrows the locator, task 04 tests in its own file |
| 5 | major | task 04, matching | Unknown topic ids undefined | Accepted: match nothing, with a test |
| 6 | major | task 01, direction | An old or past direction outlives its sort | Accepted |
| 7 | major | task 03, theme script | The obvious ways to load it fail lint or the policy | Accepted: written out |
| 8 | major | task 05, YAML | Parser options not given | Accepted: shared with OWASP, with a test |
| 9 | major | task 05, dates | Real date forms missing | Accepted |
| 10 | major | task 05, years | Only 404 described | Accepted: others make the reading partial |
| 11 | major | task 06, feeds | No limit on pages fetched | Accepted: 30 per feed |
| 12 | major | tasks 01, 04, 06 | Proofs that cannot be red | Accepted |
| 13 | major | task 02 | Behaviour without proof | Accepted: S8 to S12 |
| 14 | major | task 07, waiting | Local list against the spec, AI may hide entries | Owner chose: at once, AI may hide; spec and tests say so |
| 15 | minor | tasks 01, 04 | Old addresses change meaning | Accepted: recorded above, with scenarios |
| 16 | minor | tasks 05, 07 | README, source address, thanks | Accepted |

The critic said "Parallel plan: disagree" because of finding 4, which is fixed. It was not run again.

## Execution deviations

Not kept here: each task's deviations live in `deviations/task-NN.md`, written by the executing
session.
