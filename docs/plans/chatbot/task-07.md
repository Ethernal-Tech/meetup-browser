# Task 07 — Voice

**Goal:** A visitor speaks instead of typing: a recording goes to Gemini with the question, and what
was heard stands as their message.

**Estimate:** 2 h. **Branch:** `feat/chat-07-voice`.
**PR title:** `feat(chat): ask by voice`.

**Touches:**

- Create: `src/components/chat/use-recorder.ts`, `mic-button.tsx`, `src/lib/ai/audio.ts`,
  `audio.test.ts`, `e2e/voice.spec.ts`
- Modify: `src/components/chat/ask-field.tsx`, `chat-panel.tsx`, `use-chat.ts`,
  `src/app/privacy/page.tsx`, `docs/chatbot-questions.md`

**Interfaces:**

- Consumes: `askChat`'s `audio`, `Reply.heard` (01); `send(question, { audio })` (03).
- Produces: nothing for a later task.

Rules:

- The microphone button stands in the field by the heading and in the panel. It starts a recording,
  shows the seconds, and offers "Stop and send" and "Cancel". It stops by itself at 60 s.
- The type recorded is the first that the browser supports of `audio/webm`, `audio/ogg`,
  `audio/mp4`. `audio.ts` gives the type sent for it, without codec parameters: `audio/mp4` is sent
  as `audio/m4a`, `video/webm` as `audio/webm`.
- A browser without `MediaRecorder` or a microphone shows no button. A refused permission is said in
  words.
- A recording of more than 5 MB is not sent. It is held in memory only and dropped after the answer;
  the history holds the heard words.
- While it is sent the message reads "Voice message"; then it reads `heard`. Without `heard`, it
  reads "Voice message (words not returned)", and that stands in the history.
- Without a key the form shows first; no recording starts before a key is there.
- `/privacy/` says that the recording goes to Google. `docs/chatbot-questions.md` gains three spoken
  questions, to try in Chrome, Firefox and Safari.

## Scenarios

| Id | Kind | Given / When / Then | Proof |
| --- | --- | --- | --- |
| S1 | happy | Given a made microphone and a key, when a question is spoken, then one request holds an audio part and the heard words stand as the message | e2e `ask by voice` (red at Step 2), with `--use-fake-device-for-media-stream` and `--use-fake-ui-for-media-stream` set by `test.use({ launchOptions })` |
| S2 | negative | Given a `getUserMedia` that rejects with `NotAllowedError` (an init script), a "Cancel", and a removed `MediaRecorder`, then words, nothing sent, and no button | e2e `no recording, nothing sent` (red at Step 2) |
| S3 | negative | Given the types a browser may give (`audio/mp4;codecs=…`, `video/webm`, an unknown one), then each maps to a listed type or is refused | test `the type that is sent` (red at Step 2) |
| S4 | interaction | Given a spoken question and then a typed one, then the second request holds the heard words and no audio | e2e `history holds words` (red at Step 2) |

## Steps

- [ ] **Step 1: Write the failing tests** of the table. Add the new modules with their signatures,
  so that `npm run build` passes.
- [ ] **Step 2: See them fail.** `npm test; npx playwright test e2e/voice.spec.ts`. Expected: the build
  passes and each new test fails on its own assertion.
- [ ] **Step 3: Implement** `audio.ts`, the recorder, the button and passing the audio.
- [ ] **Step 4: Write** the privacy line and the spoken questions.
- [ ] **Step 5: See everything pass.** `npm test && npm run typecheck && npm run lint && npm run e2e`.
  Expected: all pass.
- [ ] **Step 6: Commit.**

  ```bash
  git add src e2e/voice.spec.ts docs/chatbot-questions.md
  git commit -m "feat(chat): ask by voice"
  ```

## Verify

```bash
npm test && npm run typecheck && npm run lint && npm run e2e
```

Expected: all pass; proves S1–S4.

## Done when

- A spoken question is answered and its words are seen (S1, S4).
- Without permission or support nothing is recorded or sent (S2, S3).
