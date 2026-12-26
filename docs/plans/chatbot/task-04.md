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
- "About you" is a section of the panel that opens and closes: a text area with the label "What you
  do and where you want to grow", "Save" and "Forget". It says: "Kept in this browser and sent to
  Google with each question. Other sites of the same owner can read it."
- Only the saved text is sent. `/privacy/` names the profile.

## Scenarios

| Id | Kind | Given / When / Then | Proof |
| --- | --- | --- | --- |
| S1 | happy | Given a saved profile, when a question goes out after a reload, then the request holds it | e2e `the profile goes with the question` (red at Step 2) |
| S2 | negative | Given 10,000 characters, a stored value that is no string, or a storage that throws, then 2,000 are kept, nothing breaks, and the visitor is told | test `a profile is cut and survives a broken storage` (red at Step 2) |
| S3 | interaction | Given "Forget", then storage holds nothing and the next request has no profile | e2e `forget the profile` (red at Step 2) |

## Steps

- [ ] **Step 1: Write the failing tests** of the table. Add the new modules with their signatures,
  so that `npm run build` passes.
- [ ] **Step 2: See them fail.** `npm test; npx playwright test e2e/profile.spec.ts`. Expected: the
  build passes and each new test fails on its own assertion.
- [ ] **Step 3: Implement** `profile.ts`, the section and passing it to `askChat`.
- [ ] **Step 4: See everything pass.** `npm test && npm run typecheck && npm run lint && npm run e2e`.
  Expected: all pass.
- [ ] **Step 5: Commit.**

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
