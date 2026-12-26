# Task 06 — Ask about this

**Goal:** A button on an upcoming event opens the panel about it, with three questions ready.

**Estimate:** 1 h. **Branch:** `feat/chat-06-about`.
**PR title:** `feat(chat): ask about one event`.

**Touches:**

- Create: `e2e/about.spec.ts`
- Modify: `src/components/events/event-table.tsx`, `event-browser.tsx`, `filter-groups.ts`,
  `src/components/chat/use-chat.ts`, `chat-panel.tsx`

**Interfaces:**

- Consumes: `askChat`'s `about` (01); `useChat`'s `send(question, { about })`, `ChatPanel` (03).
- Produces: `Filtering.askAbout?: (event: MergedEvent) => void`.

Rules:

- Each row and card of an event that is not over has a button "Ask AI about <title>".
- It opens the panel with "About: <title>" (removable) and the buttons "Who is it for?", "What is
  similar?", "What else is on near those days?". A typed question carries the event too, until it is
  removed or "New conversation" is pressed.
- Without a key the form shows first; the event is kept.
- Opening it sends nothing by itself.

## Scenarios

| Id | Kind | Given / When / Then | Proof |
| --- | --- | --- | --- |
| S1 | happy | Given a key, when the button of an event is pressed and "What is similar?" chosen, then the request names that event and the answer's picks show | e2e `ask about one event` (red at Step 2) |
| S2 | negative | Given past events, then they have no button, and pressing a button alone sends nothing | e2e `nothing is sent by the button` (red at Step 2) |
| S3 | interaction | Given "About:" removed, then the next request names no event; given no key, the event is kept through the form | e2e `the event is kept and removed` (red at Step 2) |

## Steps

- [ ] **Step 1: Write the failing tests** of the table.
- [ ] **Step 2: See them fail.** `npx playwright test e2e/about.spec.ts`. Expected: the new tests
  fail.
- [ ] **Step 3: Implement** the button, the header of the panel and passing `about`.
- [ ] **Step 4: See everything pass.** `npm test && npm run typecheck && npm run lint && npm run e2e`.
  Expected: all pass.
- [ ] **Step 5: Commit.**

  ```bash
  git add src e2e/about.spec.ts
  git commit -m "feat(chat): ask about one event"
  ```

## Verify

```bash
npm test && npm run typecheck && npm run lint && npm run e2e
```

Expected: all pass; proves S1–S3.

## Done when

- One press and one choice ask about an event (S1, S3).
- Nothing goes out without the visitor's question (S2).
