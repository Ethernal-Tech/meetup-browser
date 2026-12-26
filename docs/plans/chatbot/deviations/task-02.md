# Task 02 deviations

- `event-table.tsx` joins Touches: in the view of picks its hidden caption says `Picked events` (row S19). Why: the caption follows the past switch only and would announce past picks as events to come. Approved by: the owner.
- Decided (class 4): `filters.tsx` leaves out its own `Past events` chip in the view. Evidence: the task file allows one chip there and `filters.tsx` adds that chip itself. Undo: drop the sentence from the rules.
- Decided (class 4): a change that leaves the view pushes a history entry, also for a control that replaces. Evidence: the spec says Back goes to what was shown before; the search and date fields replace. Undo: drop the rule.
