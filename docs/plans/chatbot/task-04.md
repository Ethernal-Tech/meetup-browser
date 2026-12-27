# Task 04 — My profile

**Goal:** A visitor describes themselves once, under "About you" in the panel, and every question
carries it, so that recommendations fit.

**Estimate:** 1 h. **Branch:** `feat/chat-04-profile`.
**PR title:** `feat(chat): remember who the visitor is`.

**Touches:**

- Create: `src/lib/profile.ts`, `profile.test.ts`, `src/components/chat/about-you.tsx`,
  `e2e/profile.spec.ts`
- Modify: `src/components/chat/chat-panel.tsx`, `use-chat.ts`, `src/app/privacy/page.tsx`

**Interfaces:**

- Consumes: `askChat`'s `profile`, `MOST_PROFILE` (01); `ChatPanel`, `useChat`, `answerGemini` (03).
- Produces: `useProfile(): string`, `saveProfile(text): boolean`, `forgetProfile()`.

Rules:

- Kept in `localStorage` under `meetup-profile`, at most 2,000 characters. A browser that refuses
  storage keeps it for the visit and says so.
- "About you" is a section of the panel that opens and closes: a button "About you" with
  `aria-expanded` in the header, between "Ask AI" and "Close". Only while open, right under the
  header and outside the question and key forms: a text area with the label "What you do and where you
  want to grow", "Save" and "Forget". It says: "Kept in this browser and sent to Google with each
  question." and, while the site shares its address (`isShared`), "Other sites of the same owner can
  read it."
- `useChat` holds the unsaved text and whether the section is open, as it holds `draft`.
- `saveProfile` returns `false` when the text is held only for the visit; the section then says "Your
  browser will not keep it, so it is held only until you leave the page." instead of "Kept in this
  browser". When the browser refuses to remove it, it says "Your browser may still keep it."
- Only the saved text is sent. `/privacy/` names the profile.

## Scenarios

| Id | Kind | Given / When / Then | Proof |
| --- | --- | --- | --- |
| S1 | happy | Given a saved profile, when a question goes out after a reload, then the request holds it | e2e `the profile goes with the question` (red at Step 2) |
| S2 | negative | Given 10,000 characters, a stored value that is no string, or a storage that throws, then 2,000 are kept, nothing breaks, and the visitor is told | test `a profile is cut and survives a broken storage` (red at Step 2) |
| S3 | interaction | Given "Forget", then storage holds nothing and the next request has no profile | e2e `forget the profile` (red at Step 2) |
| S4 (round 0) | boundary | Given 1,999 characters and then an emoji, saved or stored, then what is shown and sent has at most `MOST_PROFILE` characters and no half of the emoji | test `a profile is cut without half a character` |
| S5 (round 0) | negative | Given a saved profile, when an empty or blank text is saved, then nothing stays under `meetup-profile` and the next request has no profile | test `an empty profile is forgotten` |
| S6 (round 0) | negative | Given an old stored profile and a `setItem` that throws, when a new one is saved, then the new one is shown and sent, and the visitor is told | test `a refused write does not bring back the old profile` |
| S7 (round 0) | negative | Given a stored profile and a `removeItem` that throws, when it is forgotten, then it is not shown or sent for the visit, and the visitor is told it may still be stored | test `forget holds when storage refuses to remove` |
| S8 (round 0) | interaction | Given a saved profile changed in the text area but not saved, then a question carries the saved text only | e2e `only the saved profile is sent` |
| S9 (round 0) | interaction | Given unsaved text, when the panel is closed by the button, Esc or "Show in the list" and opened again, then the text and the open section are still there | e2e `an unsaved profile survives closing the panel` |
| S10 (round 0) | interaction | Given the focus in the profile while an answer is awaited, when the key is refused, then focus and text stay | e2e `a late refusal leaves the profile that is being typed` |
| S11 (round 0) | interaction | Given 390 px, the section closed or open, then Tab and Shift+Tab stay in the dialog, and Enter in the profile makes a new line and sends nothing | e2e `about you by keyboard on a phone` |
| S12 (round 0) | interaction | Given the focus on "Save" or "Forget", when pressed, then it stays in the panel and Esc still closes it | e2e `save and forget keep the focus` |
| S13 (round 0) | interaction | Given two tabs with a saved profile, when one forgets it and the other then asks, then that request has no profile | e2e `a profile forgotten in another tab is not sent` |
| S14 (round 0) | interaction | Given no key, when a question waits, a profile is saved and then the key, then nothing goes to Google before the key, and the request holds the profile | e2e `a profile without a key goes nowhere` |
| S15 (round 0) | interaction | Given a saved profile, then it stays through "New conversation" and "Remove the key", and "Ask again" sends the current one | e2e `the profile outlives the conversation and the key` |
| S16 (round 0) | interaction | Given answers made with a profile, when it is forgotten and a follow-up goes out, then there is no profile block; the earlier exchanges still go until "New conversation" | e2e `forget the profile` |
| S17 (round 0) | negative | Given a profile, then the rules of the question say that the words of `filters.text` are never taken from it, so that it does not reach the address | test `the rules keep the profile out of the search words` in `chat.test.ts` |
| S18 (round 0) | happy | Given `/privacy/`, then the list of what goes with each question names the profile, and "What your browser keeps" says where it is kept | e2e `the privacy page names the profile` |
| S19 (round 0) | boundary | Given 1280 x 800 without a key and 844 x 390 with one, the section closed or open, then "Save the key" stays in view, the conversation keeps 128 px, and every control of the section can be scrolled into view | e2e `about you takes no room from the conversation` |

## Steps

- [x] **Step 1: Write the failing tests** of the table. Add the new modules with their signatures,
  so that `npm run build` passes.
- [x] **Step 2: See them fail.** `npm test; npx playwright test e2e/profile.spec.ts`. Expected: the
  build passes and each new test fails on its own assertion.
- [x] **Step 3: Implement** `profile.ts`, the section and passing it to `askChat`.
- [x] **Step 4: See everything pass.** `npm test && npm run typecheck && npm run lint && npm run e2e`.
  Expected: all pass.
- [x] **Step 5: Commit.**

  ```bash
  git add src e2e/profile.spec.ts
  git commit -m "feat(chat): remember who the visitor is"
  ```

## Verify

```bash
npm test && npm run typecheck && npm run lint && npm run e2e
```

Expected: all pass; proves S1–S3.

## Done when

- A saved profile goes with each question until it is forgotten (S1, S3).
- A broken storage or a long text does no harm (S2).
