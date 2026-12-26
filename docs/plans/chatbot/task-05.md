# Task 05 — My list and calendar

**Goal:** A visitor keeps events with a star, sees them as "My list", and downloads those or the AI's
picks as one calendar file.

**Estimate:** 2.5 h. **Branch:** `feat/chat-05-list`.
**PR title:** `feat(list): keep events and add them to a calendar`.

**Touches:**

- Create: `src/lib/saved.ts`, `saved.test.ts`, `src/lib/events/calendar.ts`, `calendar.test.ts`,
  `src/components/events/star-button.tsx`, `calendar-button.tsx`, `e2e/list.spec.ts`
- Modify: `src/lib/events/query.ts`, `query.test.ts`, `list.ts`, `list.test.ts`
- Modify: `src/components/events/event-table.tsx`, `event-browser.tsx`, `filters.tsx`,
  `filter-groups.ts`, `src/components/chat/pick-list.tsx`, `use-chat.ts`,
  `src/app/privacy/page.tsx`

**Interfaces:**

- Consumes: `idsOf`, `viewsLeft` (02); `askChat`'s `saved` (01); `useChat` (03).
- Produces: `useSaved(): string[][]`, `toggleSaved(event)`, `savedIds(saved): string[]`,
  `calendarOf(events, now): string`, `Query.saved: boolean` (`saved=1`).

Rules of the list:

- Kept in `localStorage` under `meetup-saved` as one array of ids per event: `idsOf(event)` at the
  moment of the star. At most 200 events; a stored value of another form is dropped. An event is
  saved when any of its `idsOf` is in any entry. A star beyond 200 is refused in words, after
  entries that are in neither file of events were dropped.
- `past.json` is loaded when a saved id is not among the upcoming events, and `<n>` shows after that.
- Beside the open list stands: "Kept in this browser. Other sites of the same owner can read it."
- Each row and card has a star button, "Save <title>" or "Remove <title> from my list", with
  `aria-pressed`. By the tabs stands "My list (<n>)" when something is saved.
- The view (`saved=1`) lists saved events, upcoming and past (both files), in the order of `sort`,
  with no other filter; `viewsLeft` leaves it as it leaves picks, and each view leaves the other.
  `listOf` and `removals` get the saved ids as a last argument, `saved: ReadonlySet<string>`,
  empty by default. Its chip is "My list (<found>)". `n` counts saved events that are in the data.
- A question carries the current `id` of each saved event, not the old ones a star keeps.
- A star that the browser cannot keep is said, not lost silently.

Rules of the calendar (`calendarOf`), a fixed format after RFC 5545:

- `VCALENDAR` with `VERSION:2.0` and `PRODID:-//Meetup Browser//EN`; one `VEVENT` per event with
  `UID:<id>@meetup-browser`, `DTSTAMP` from `now`, `SUMMARY`, `LOCATION` (venue, city, country
  name; left out when empty) and `URL`, which is written unescaped and only when `linkOf` of
  `src/lib/events/link.ts` takes it.
- A day without an hour: `DTSTART;VALUE=DATE` and `DTEND;VALUE=DATE` on the day after the last one.
  With an hour: `DTSTART` and `DTEND` in UTC (`…Z`); no `DTEND` without an end after the start.
- `\`, `;`, `,` and line breaks are escaped; lines end in CRLF and are folded at 75 octets without
  splitting a character.
- "Add to calendar" downloads `meetup-browser.ics` of the picks in the pick list, and "Add all to
  calendar" of "My list". Built in the browser from the data only.

## Scenarios

| Id | Kind | Given / When / Then | Proof |
| --- | --- | --- | --- |
| S1 | happy | Given two starred events, one past, when "My list" is opened after a reload, then both are listed, the note on other sites stands beside them, the file downloaded has both, and the first row at 1280 x 800 is above 400 px | e2e `keep events and download them` (red at Step 2) |
| S2 | happy | Given events of one day, of three days and with an hour and offset, when written, then the dates are those of the rules | test `days and hours in a calendar` (red at Step 2) |
| S3 | negative | Given a title with `;`, `,`, `\`, a line break, `BEGIN:VEVENT` and a long Cyrillic text, then it stays one folded, escaped `SUMMARY` | test `a title cannot add lines to the file` (red at Step 2) |
| S4 | negative | Given a stored value that is no list, 500 entries, or a storage that throws, then the page works and at most 200 are kept | test `a broken saved list does no harm` (red at Step 2) |
| S5 | interaction | Given a saved id that is now among `alsoIds`, then the event still has its star and stands in "My list" | test `a star follows a merged event` (red at Step 2) |
| S6 | interaction | Given "My list" open, when a tab is pressed, then the view is left; a shared `?saved=1` without a list says that nothing is saved here | e2e `leaving my list` (red at Step 2) |
| S7 | interaction | Given picks from the chat, then "Add to calendar" downloads them, and the next question carries the saved ids | e2e `picks to the calendar` (red at Step 2) |

## Steps

- [ ] **Step 1: Write the failing tests** of the table. Add the new modules with their signatures,
  so that `npm run build` passes.
- [ ] **Step 2: See them fail.** `npm test; npx playwright test e2e/list.spec.ts`. Expected: the build
  passes and each new test fails on its own assertion.
- [ ] **Step 3: Implement** `saved.ts`, `calendar.ts` and the `saved` view in `query.ts`, `list.ts`.
- [ ] **Step 4: Implement** the star, "My list", the calendar buttons, and pass saved ids to
  `askChat`. Name the saved list in `/privacy/`.
- [ ] **Step 5: See everything pass.** `npm test && npm run typecheck && npm run lint && npm run e2e`.
  Expected: all pass, also `the table starts high`.
- [ ] **Step 6: Commit.**

  ```bash
  git add src e2e/list.spec.ts
  git commit -m "feat(list): keep events and add them to a calendar"
  ```

## Verify

```bash
npm test && npm run typecheck && npm run lint && npm run e2e
```

Expected: all pass; proves S1–S7.

## Done when

- Starred events stay, follow merges and are listed as "My list" (S1, S4, S5, S6).
- Picks and the list download as a sound calendar file (S2, S3, S7).
