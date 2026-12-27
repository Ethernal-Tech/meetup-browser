# Chatbot — implementation plan

> **For agentic workers:** run this plan with `/core:execute docs/plans/chatbot`. Implementers and
> reviewers receive this index plus their own `task-NN.md` only. Steps use checkbox (`- [ ]`)
> syntax; only the executing session ticks them.

**Goal:** A visitor asks for events in their own words, by typing or speaking, with their own Gemini
key. The answer sets the filters of the list or picks events, plans them for a calendar, knows the
visitor's profile and saved events, and answers about one event.

**Architecture:** The static export stays. `src/lib/ai/chat.ts` builds one question (the rules, the
whole list of upcoming events, the conversation) and checks the answer; `gemini.ts` stays the only
place that calls Google. Picked events are a view of the list, held in the address. Components in
`src/components/chat/` hold the key form, the button and the panel. Logic has Vitest tests; the
browser tests answer for Google themselves.

**Tech stack:** Node 22.x, Next 16.5.3, React 19.3.1, Tailwind 4.3.5, TypeScript 6.0.3,
Vitest 5.1.2, Playwright 1.66.1.

**Spec:** `docs/superpowers/specs/2026-12-26-chatbot-design.md`.

## Global constraints

- No new runtime dependency and no server. `npm test` never uses the network; `npm run e2e` answers
  every request to Google itself. No agent makes a call with a real key.
- The visitor's key goes only into the `x-goog-api-key` header of a request to
  `generativelanguage.googleapis.com`: never into an address, a log, an error text or the history.
  The secret `GEMINI_API_KEY` never reaches the site.
- Every text of a source and every word of the model is hostile: it reaches the page only as text.
  `react/no-danger` stays on. No Markdown, no links made from such text.
- The content security policy of `scripts/policy.mjs` is not loosened.
- Without a key the list works as before: the tests in `e2e/` that exist keep passing unchanged,
  unless a task names the test it changes.
- Code, comments, page text and documents are in English, in the style of the file at hand.
- Conventional commits. One task is one pull request. The repository is public: nothing about the
  owner's company or its plans in files, commits or pull requests.
- Pushes and merges wait for the owner.
- Before each commit: `npm test && npm run typecheck && npm run lint`.

## Facts verified while planning (26 December 2026)

| Fact | Result | Source |
| --- | --- | --- |
| Call from a browser | The preflight of `v1/interactions` answers 200 with the page's origin, `content-type` and `x-goog-api-key` allowed | `curl -X OPTIONS` |
| A refused key | HTTP 400, body has `API_KEY_INVALID` | `curl` with a made-up key |
| Request today | `model`, `input: [{type:"text",text}]`, `store:false`, `response_format:{type:"text",mime_type:"application/json",schema}` | `src/lib/ai/gemini.ts` |
| History and rules | top-level `system_instruction` (text); `input` may be steps `{type:"user_input"\|"model_output", content:[part]}`. Read in the docs, not tried with `v1` | https://aistudio.google.com/api-reference/interactions-api/create-interaction |
| Audio part | `{type:"audio", data:<base64>, mime_type}`; `audio/webm`, `audio/ogg`, `audio/m4a` are listed, `audio/mp4` is not; a request is at most 20 MB | same, and https://aistudio.google.com/docs/audio |
| Limits of a free key | not published | https://aistudio.google.com/docs/rate-limits |
| Models of the chat (27 December 2026) | `gemini-3.5-flash-lite`, `gemini-3.8-flash` and `gemini-helium` have a free tier; `gemini-4-carbon` and `gemini-4-neon` do not; all take `thinking_level: "high"`. The flash-lite price was read only in a summary of the page. Not tried with a key; the docs show `v1beta`, the code calls `v1` | https://aistudio.google.com/docs/models, https://aistudio.google.com/docs/pricing, https://aistudio.google.com/docs/thinking |
| Terms | only paid use for visitors from the EEA, Switzerland, the UK; 18 or older; professional or business use | https://ai.google.dev/gemini-api/terms |
| Policy of the page | `connect-src` already allows Google's address | `scripts/policy.mjs` |
| First row of the list | 387 px at 1280 x 800, list 1200 px wide | Playwright on the built site |
| Size of the list | 1,263 shown upcoming events, about 136,000 characters with descriptions | live `events.json` |
| Merged events | keep the source ids of the others, not their event ids | `src/lib/events/merge.ts` |
| Key on a shared address | Grants Assistant keeps it in memory only; its `isShared(path, address)` | `Ethernal-Tech/grants-assistant`, `src/lib/data.ts` |

## Review focus

1. **Text of an event that gives orders or breaks the form of a line** (task 01).
2. **A wrong or hostile answer**: unknown values, numbers out of range, huge texts (task 01).
3. **The key**: stored where it must not be, or repeated in a text (tasks 01, 03).
4. **Old and hand-made addresses** with `pick=` and `saved=`, ids that are gone (tasks 02, 05).
5. **The open panel over the list** at 390, 1024, 1280 and 1700 px (task 03).

## Shared interfaces

Task 01 builds the whole request contract, so that later tasks only pass values to it.

| Name | Value or signature | Produced by | Used by |
| --- | --- | --- | --- |
| `Part`, `Step`, `Question` | in `gemini.ts`, see task 01 | 01 | – |
| `NoAnswer` | gains `"billing"`; `detail` of `failed` may be `"timed out"`, `"no response"`, `"stopped"` | 01 | 03 |
| `askChat(asking: Asking, ask?): Promise<ChatAnswer>` | `src/lib/ai/chat.ts`, types in task 01 | 01 | 03–07 |
| `chatModels`, `ChatModel`; `Asking.model`, `Question.model` | `src/lib/ai/models.ts` | 03 | 07 |
| `MOST_QUESTION` (1000), `MOST_PICKS` (15), `MOST_PROFILE` (2000) | `chat.ts` | 01 | 03, 04 |
| `Query.pick: string[]` | address `pick=<id>`, repeated, at most 30 | 02 | 03 |
| `MergedEvent.alsoIds?: string[]` | ids of the listings merged into an event | 02 | 05 |
| `idsOf(event): string[]` | `list.ts`: own id and `alsoIds` | 02 | 03, 05 |
| `viewsLeft(next: Partial<Query>): Partial<Query>` | `query.ts`: a change of a filter also leaves the views; `useQuery` applies it | 02 | 03, 05 |
| `linkOf(url): string \| undefined` | `src/lib/events/link.ts`: only `http` and `https` | 03 | 05 |
| `isShared`, `useKey()`, `saveKey(key, remember): boolean`, `forgetKey()` | `src/lib/ai/key.ts` | 03 | 04, 07 |
| `useChat(...)` with `send(question, extra?: { about?: string; audio?: { data: string; mime: string } })` | `src/components/chat/use-chat.ts` | 03 | 04–07 |
| `ChatPanel`, `AskButton` | `src/components/chat/chat-panel.tsx`, `ask-button.tsx` | 03 | 04–07 |
| `answerGemini(page, answers)` | `e2e/support/gemini.ts` | 03 | 04–07 |
| `useSaved()`, `toggleSaved(event)`, `savedIds(saved): string[]` | `src/lib/saved.ts` | 05 | – |

## Tasks

| # | Task | PR title | Estimate | Impl. | Review | Depends | Wave |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 01 | Question and answer | `feat(chat): build the question to Gemini and check its answer` | 3 | sonnet | opus | – | 1 |
| 02 | Picked events as a view of the list | `feat(table): show picked events as a view of the list` | 2 | sonnet | sonnet | – | 1 |
| 03 | Key, field and panel | `feat(chat): ask for events in your own words` | 4.5 | sonnet | sonnet | 01, 02 | 2 |
| 04 | My profile | `feat(chat): remember who the visitor is` | 1 | sonnet | sonnet | 03 | 3 |
| 05 | My list and calendar | `feat(list): keep events and add them to a calendar` | 2.5 | sonnet | sonnet | 04 | 4 |
| 06 | Ask about this | `feat(chat): ask about one event` | 1 | sonnet | sonnet | 05 | 5 |
| 07 | Voice | `feat(chat): ask by voice` | 2 | sonnet | sonnet | 06 | 6 |

Estimates are the time of one engineer working with Claude, from the start of a task to its PR,
written before the tasks start: 16 h.

No budget: the earlier plan has no wave line with a plan total.

### Order and waves

Dependencies: 01 and 02 → 03 → 04 → 05 → 06 → 07.

Wave 1 runs 01 and 02 together: 01 touches only `src/lib/ai/`, 02 only the list, its query and the
merge. 04 to 07 follow one another because all of them edit the panel and `use-chat.ts`.

**Wave 2 waits for the owner:** after 01 is merged, the owner runs `scripts/try-chat.ts` with their
own key (`review.md`). The request's form is mended before 03 is built on it.

**Wave 3 waits for the owner:** after 03 is merged, the owner tries the chat with their own key
(`review.md`). What that shows wrong is mended first.

Shared files: this index and `review.md`.

Max parallel: 2 (only wave 1 has two tasks).

Pre-review: on

Task format: v2

## Workflow

`/core:execute` runs each task: worktree, round 0, implementer, review, verify, PR and merge order.
This plan departs from it only as listed: no journal fragments, the repository keeps none.

## Plan done when

- At 1280 x 800 the first row of the list starts higher than 400 px.
- Without a key the list works as before, and nothing goes to Google.
- A question can end in filters or in picks that the list shows, and Back undoes it.
- `npm test`, `npm run e2e`, `npm run typecheck` and `npm run lint` pass.
- The owner has tried the questions of `docs/chatbot-questions.md` with their own key.
- All seven pull requests are merged.
