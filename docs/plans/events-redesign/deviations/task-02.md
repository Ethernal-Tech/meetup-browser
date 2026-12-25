# Task 02 deviations

- `src/lib/events/list.ts` and its test changed, though the task does not list them: `removals` counts the values of one filter in one pass. Why: the line task 01 left for this task. Approved by: the plan's "For task 02" line.
- The third line of a card also says `Free` or `Paid` when the event states it. Why: a card has no price column, and the price would be lost below 1280 px. Approved by: the executing session.
- The menu of the Event column also sorts by language. Why: language has no column, and the "Sort by" list that offered it is gone from 1280 px. Approved by: the executing session.
- In a column menu the filters come before the sorting, and the menu scrolls as a whole. Why: in the Place menu no country was in sight; a click on the column name sorts too. Approved by: the executing session.
- An open menu is held in place while chips and notices above the table change. Why: it moved from under the pointer on every tick. Approved by: the executing session.
- A sentence stands before `Show past events`, and with no events the venue note and the sort list are hidden. Why: the button gave no reason, and on a phone the ways out were off the screen. Approved by: the executing session.
- The line with the count says `upcoming` or `past` events and has a button to the other list. Why: nothing on the page said that only upcoming events are listed. Approved by: the user.
- The groups of the panel are closed until opened, each saying what is chosen in it; the spec has them expanded in place. Why: all open made about three screens on a phone. Approved by: the user.
