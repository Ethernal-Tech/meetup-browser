# Task 03 — The panel

**Goal:** A "Details" button opens a panel with everything the site knows about an event, on a wide
screen at the side and on a phone over the whole screen.

**Estimate:** 3 h. **Branch:** `feat/details-03-panel`.
**PR title:** `feat(table): show the details of an event in a panel`.

**Touches:**

- Create: `src/lib/events/details.ts`, `src/lib/events/details.test.ts`,
  `src/components/events/use-details.ts`, `src/components/events/details-panel.tsx`,
  `e2e/details.spec.ts`
- Modify: `src/lib/events/query.ts` and its test (`open`), `src/components/events/use-query.ts`,
  `src/components/events/event-table.tsx` (the button), `src/components/events/event-browser.tsx`
  (the panel), `src/app/globals.css`, `e2e/support/events.ts`, `README.md`

**Interfaces:**

- Consumes: `Detail`, `MergedEvent.details` (task 01); `details.json` in the form of the index.
- Produces: `hasDetails(event: MergedEvent): boolean`, `priceText(event: MergedEvent, detail?: Detail): string | null`,
  `Query.open: string | null`, written in the address as `event=<id>`.

**What it must do**

- `hasDetails`: true when `event.details`, a description, an organizer or a venue is there. Only
  then has a row the button "Details", with the name of the event in its accessible name.
- `open` is read from the address only in the form of an id (`dev-events-0123456789ab`). The event is
  looked up in all loaded events of the chosen list (to come, or past), whatever the filters and the
  page. Every change that does not name `open` clears it. Opening keeps the page of the list.
- History: a panel opened by its button adds a step and is closed with `history.back()`; one opened
  from a shared address is closed by replacing the step.
- The panel is a native `dialog` opened as modal: Esc and a "Close" button close it. The focus goes
  to the button that opened it, or to the count of events when its row is not shown.
- It shows, only when known: title, days, place with the map link, format, type, topics, language,
  organizer, price, description, the sources, and "Open the organizer's page" (new tab). A
  description of the source wins over the page's. A description or price from `details.json` says
  "From the organizer's page".
- `details.json` is loaded when the first panel of an event with `details: true` is opened. While it
  loads the panel shows what the list knows; when it fails it says so and offers to try again.
- `README.md`: the panel, and that organizers' pages are read, with a link to `docs/sources.md`.

## Scenarios

| Id | Kind | Given / When / Then | Proof |
| --- | --- | --- | --- |
| S1 | happy | Given an event with an entry, when "Details" is pressed, then the panel shows its description and price, marked as from the organizer's page | e2e `shows what the organizer says` (red at Step 2) |
| S2 | negative | Given an event with nothing beyond its row, then it has no button, while another has one | e2e `offers details only where there are some` (red at Step 2) |
| S3 | negative | Given an open shared address of an event that shows its panel, when the address then names a gone id or `<img src=x>`, then the list shows and no panel | test `reads only an id from the address` and e2e `ignores an event that is gone` (red at Step 2) |
| S4 | interaction | Given page 2 of the list, when a panel is opened and closed, then page 2 stays; Back closes an open panel; after open and close, Back leaves the list | e2e `keeps the list as it was` (red at Step 2) |
| S5 | negative | Given `details.json` answers 500, then the panel shows what the list knows, says so, and "Try again" works | e2e `says when the details cannot be loaded` (red at Step 2) |
| S6 | interaction | Given no panel, or a panel of an event with only an organizer, then `details.json` is not asked for; at phone width the panel covers the screen | e2e `loads the details only when asked` (red at Step 2) |
| S7 | happy | Given `?page=2&event=<id of an event of page 1>`, when opened, then that panel is open; Esc closes it and the focus is on the count | e2e `opens from a shared address` (red at Step 2) |

## Steps

- [ ] **Step 1: Write the failing tests** of S1–S7: rules in `details.test.ts` and `query.test.ts`,
  the rest in `e2e/details.spec.ts`. In `e2e/support/events.ts`, `event()` gives ids of the real form
  (`owasp-` and 12 hex characters of a hash of the title), and a helper `serveDetails` answers
  `data/details.json`.
- [ ] **Step 2: Run them and see them fail.** `npm test -- details query` and
  `npm run e2e -- details`. Expected: fails.
- [ ] **Step 3: Implement** as above, with the classes and tokens the page already uses, in both
  themes.
- [ ] **Step 4: Run them and see them pass.**
  `npm test && npm run typecheck && npm run lint && npm run e2e`. Expected: all pass.
- [ ] **Step 5: Commit.**

  ```bash
  git add src e2e README.md
  git commit -m "feat(table): show the details of an event in a panel"
  ```

## Verify

```bash
npm test && npm run typecheck && npm run lint && npm run e2e
```

Expected: exit 0; proves S1–S7.

## Done when

- A visitor reads the details of an event without leaving the list, and the address of an open panel
  can be shared (S1, S4, S7).
