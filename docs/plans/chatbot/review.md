# Chatbot — review log

Deviations from the spec, critic findings, owner actions and execution notes for this plan.

## Critic brief

`core:plan-critic` reviews this plan once, after every task file is written and before execution. It
reads the spec, `index.md`, every `task-NN.md` and this file. Weigh specially: the visitor's key,
text of events and answers of the model as hostile input, and whether the list without a key keeps
working.

## Planned deviations from the spec

| # | Spec | Plan | Why |
| --- | --- | --- | --- |
| 1 | Five pull requests | Seven: the question and the view of picks come before the panel | One task must fit one implementer and one review |
| 2 | Picks take the place of the filters | The view of picks also lists past events | A shared plan should not lose an event the day it is over |

## Owner actions

- [ ] Accept or correct the estimates in `index.md`.
- [ ] Say when the branch with the spec and this plan is merged, before execution.
- [x] After task 01 is merged and before task 03 starts: try the request with your own key.
  Done on 26 December 2026 on task 01's branch, before the merge, with a typed and a spoken question
  (WAV): Google takes the request as built. The answer to the spoken one named 1 of the 9 upcoming
  conferences in Belgrade and Novi Sad that it asked about. Mended the same day with sharper rules
  and more thinking: a typed run then named 8 of the 9 and no wrong one. The spoken question has not
  been asked again, and WebM, Ogg and M4A are untried. In the repository, on your computer:

  ```bash
  npm ci
  mkdir -p public/data
  curl -o public/data/events.json https://ethernal-tech.github.io/meetup-browser/data/events.json
  read -rs GEMINI_API_KEY && export GEMINI_API_KEY
  npx jiti scripts/try-chat.ts
  ```

  The third command waits for you to paste the key and press Enter; it keeps it out of the shell's
  history. Then once more with a short recording: `npx jiti scripts/try-chat.ts recording.ogg`.
- [ ] After task 03 is merged and before task 04 starts: try the questions of
  `docs/chatbot-questions.md` with your own key, on your computer. This tries how good the
  answers are.
  On 27 December 2026, before the merge, the owner tried the panel on task 03's branch and said that
  it works. Which questions were asked and how good the answers were is not recorded.
- [ ] With task 03's pull request: look at the screenshots in `test-results/shots/`.
- [ ] After task 07: try the spoken questions in the browsers you have.

## Critic findings

Filled after the critic pass: every finding with its decision.

| # | Severity | File and step | Finding | Decision |
| --- | --- | --- | --- | --- |
| 1 | blocker | task 01, marking | The question was marked as material never to follow | Accepted: not marked, stands last; asserted in S3 |
| 2 | major | task 01, filters | A stranger's address reached the model unmarked | Accepted: marked, known values only; shown picks as numbers (`shown`) |
| 3 | major | task 01, Touches | `sort.test.ts` would break | Accepted: in Touches and Step 3; 90,000 default |
| 4 | major | tasks 01, 02 | A required `alsoIds` breaks `main` after both merge | Accepted: optional |
| 5 | major | Step 2 of 02-07 | A red run that fails only at the build | Accepted: signatures first |
| 6 | major | task 03, applying | The old query was not cleared | Accepted: from `clearedQuery` |
| 7 | major | tasks 02, 03 | A late answer undid newer choices | Accepted: `change` on the latest query, S12 |
| 8 | major | tasks 02, 05 | Picks waited for the past events | Accepted: loaded only when needed |
| 9 | major | task 03, privacy link | The link lost the conversation | Accepted: new tab, stop on unmount |
| 10 | major | task 01, schema | Optional fields and a late first real call | Accepted: required and nullable; the owner tries after task 01 |
| 11 | major | task 01, reading | Filters had no bounds | Accepted: through `parseQuery` |
| 12 | major | task 03, scenarios | A row that could not be red, rules without proof | Accepted: S6 changed, S10 to S12 |
| 13 | major | task 05 | The note beside the lists was missing | Accepted |
| 14 | major | task 07, proofs | The made microphone needs both flags | Accepted |
| 15 | minor | task 05, calendar | Addresses in `URL` and `DTEND` | Accepted: `linkOf` moved in task 03 |
| 16 | minor | task 05, saved ids | Old ids, the 201st star | Accepted |
| 17 | minor | task 03, errors | No words for HTTP 500 | Accepted |
| 18 | minor | task 07 | `heard` can be null | Accepted |
| 19 | minor | tasks 03, 05 | Row height with a star, screenshots | Accepted |

The critic said "Parallel plan: agree", which assumes finding 4 is fixed, as it is.

## Execution deviations

Not kept here: each task's deviations live in `deviations/task-NN.md`, written by the executing
session.
