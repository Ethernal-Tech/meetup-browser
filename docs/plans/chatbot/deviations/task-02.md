# Task 02 deviations

- `event-table.tsx` joins Touches: in the view of picks its hidden caption says `Picked events` (row S19). Why: the caption follows the past switch only and would announce past picks as events to come. Approved by: the owner.
- Decided (class 4): `filters.tsx` leaves out its own `Past events` chip in the view. Evidence: the task file allows one chip there and `filters.tsx` adds that chip itself. Undo: drop the sentence from the rules.
- Decided (class 4): a change that leaves the view pushes a history entry, also for a control that replaces. Evidence: the spec says Back goes to what was shown before; the search and date fields replace. Undo: drop the rule.
- Decided (class 3): S2 is tested in `merge.test.ts`, S3 and S5 in `list.test.ts`. Evidence: the task names no file; these have the helpers. Undo: move the tests.
- Decided (class 3): `toSearch` writes `pick=` last. Evidence: no rule sets an order. Undo: move the line and the regex of S23.
- Decided (class 4): while `past.json` loads, the picks already found are listed with no loading text. Evidence: "What was found is listed at once". Undo: a status line in `event-browser.tsx`.
- Decided (class 4): the chip reads `AI picks` with no number while nothing is found and the past loads or has failed. Evidence: the number is not known yet. Undo: pass `found.length`.
- Decided (class 4): the empty result of the view keeps "Nothing matches these filters." Evidence: S22 asks only that the search is not named. Undo: a text of its own for the view.
