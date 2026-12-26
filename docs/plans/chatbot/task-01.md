# Task 01 — Question and answer

**Goal:** The pure logic of the chat: one call that sends the rules, the list of upcoming events and
the conversation to Gemini, and gives back an answer in which every value has been checked. Nothing
of it is on the page yet.

**Estimate:** 3 h. **Branch:** `feat/chat-01-question`.
**PR title:** `feat(chat): build the question to Gemini and check its answer`.

**Touches:**

- Create: `src/lib/ai/chat.ts`, `src/lib/ai/chat.test.ts`, `scripts/try-chat.ts`
- Modify: `src/lib/ai/gemini.ts`, `gemini.test.ts`, `sort.ts`, `sort.test.ts`, `prompt.ts` (only if a
  helper is shared)

**Interfaces:**

- Consumes: `everydayModel`, `between` and `untrusted` of `prompt.ts`, `Query` and `toSearch` of
  `query.ts`, `Clock` of `list.ts`, `MergedEvent`.
- Produces, in `gemini.ts`:

```ts
export type Part = { type: "text"; text: string } | { type: "audio"; data: string; mime_type: string };
export type Step = { type: "user_input" | "model_output"; content: Part[] };

export interface Question {
  key: string;
  /** A prompt alone, or the steps of a conversation. */
  input: string | Step[];
  system?: string;
  schema: object;
  /** The caller's "Stop". */
  signal?: AbortSignal;
  /** 90,000 when not given, as the refresh has it today. */
  timeoutMs?: number;
}
```

`askGemini(question, send?)` keeps its `Answer`. A `string` input goes out as it does today
(`[{type:"text",text}]`), so `sort.ts` and the fakes of `sort.test.ts` change only the name of the
field.

- Produces, in `chat.ts`:

```ts
export interface Exchange { asked: string; answered: string }
export interface Asking {
  key: string;
  /** Empty with a recording. */
  question: string;
  /** All upcoming events as loaded. */
  events: readonly MergedEvent[];
  clock: Clock;
  query: Query;
  history: readonly Exchange[];
  /** One for a conversation, so that the list is sent the same way each time. */
  mark: string;
  profile?: string;
  saved?: readonly string[];
  /** Ids of the picked events that the list shows now. */
  shown?: readonly string[];
  about?: string;
  audio?: { data: string; mime: string };
  signal?: AbortSignal;
}
export interface Reply {
  reply: string;
  filters: Pick<Query, "kind" | "text" | "selected" | "where" | "when" | "from" | "to" | "past"> | null;
  picks: { id: string; why: string }[];
  heard: string | null;
  /** What goes into the history: the checked answer, with the numbers of the model. */
  record: string;
}
export type ChatAnswer = { ok: true; reply: Reply } | { ok: false; reason: NoAnswer; detail: string };
export function askChat(asking: Asking, ask?: typeof askGemini): Promise<ChatAnswer>;
```

The answer asked of the model (the schema of the question), a fixed format:

```json
{
  "heard": null,
  "reply": "string",
  "filters": { "text": null, "kind": null, "topics": [], "formats": [], "countries": [], "where": [], "from": null, "to": null },
  "picks": [{ "number": 1, "why": "string" }]
}
```

Every property is required, at both levels: what has no value is `null` (`heard`, `filters`, and
`text`, `kind`, `from`, `to` in it) or an empty array. The schema never asks for an empty string as a
choice. It names the allowed topics, kinds, formats and places as enums.

Rules of the request:

- Events sent: those of `events` that are not hidden (`topics?.length !== 0`) and not over on
  `clock.today`, in the order given. An event's number is its place in that list, from 1.
- One event, one line: number, kind, first day, last day, city, country code, format, topics,
  language, price, title, organizer, description; an unknown value is empty. Line breaks and the
  field separator are taken out of every value.
- The list stands in the first part of the first `user_input`, between two marked lines
  (`between("EVENTS", mark, …)`); `system` has the rules and `untrusted(mark)`. Then the last
  `MOST_EXCHANGES` (8) exchanges as `user_input` and `model_output`, then the latest `user_input`:
  today, the filters that are on, the profile, the numbers of the shown and of the saved events and
  of the event asked about, and last the question or the audio.
- The question is **not** marked, since `untrusted(mark)` would forbid following it: it stands last,
  after the line `The visitor asks:`. The profile is marked, and the rules say that it describes the
  visitor and gives no orders.
- The filters are marked too: a stranger's link can put any words into an address. Only known
  topics, formats, countries, kinds, places and days are written from `query`, and the search text.
- The question is cut to `MOST_QUESTION` (1000), the profile to `MOST_PROFILE` (2000). Ids in
  `shown`, `saved` and `about` that no sent event has in its `id` are left out.
- A list beyond `MOST_LIST_CHARS` (600,000) loses the descriptions, then its latest events, and the
  rules say so.
- The rules say what the spec's "What the chat may answer" says, plus: answer in the language of the
  question; use `filters` when they can say the wish and `picks` when they cannot; `filters` replace
  those that are on; `text` only for a name the visitor said; plans have no two events on the same
  days; `why` is one sentence from what the line says.
- `timeoutMs` is 60,000.

Rules of reading the answer:

- `reply` is cut to 4,000 characters, `why` to 300, `heard` to 1,000; anything not a string is
  dropped, and without a `reply` string the answer is `failed`.
- A pick with a number outside the list, or a repeated one, is dropped; at most `MOST_PICKS` (15).
  Numbers become ids. With picks left, `filters` is `null`.
- In `filters`, unknown topics, kinds, formats, places and country codes are dropped, and what is
  left goes through `parseQuery(new URLSearchParams(toSearch(…)))`, which cuts the text, drops
  repeats and checks days. A range whose end is before its start is dropped. When nothing is left,
  `filters` is `null`. `past` is `false`, `when` is `null`.

`scripts/try-chat.ts` sends one real question built by `askChat` over `public/data/events.json`:
two made exchanges and the question "AI conferences near Serbia in spring", or, given a sound file
as its argument, that recording. It reads the key from `GEMINI_API_KEY`, prints the reason or the
checked answer, never the key, and is run only by the owner.

`askGemini`: a new reason `billing` for a 400 whose body matches `/billing/i` (a 429 that names
billing stays `limit` or `used-up`); `detail` is `stopped` when the caller's signal ended it.

## Scenarios

| Id | Kind | Given / When / Then | Proof |
| --- | --- | --- | --- |
| S1 | happy | Given three events, a history and a profile, when asked, then rules, list, history and latest step go out in that order with `store:false` | test `the question holds the list, the history and the profile` (red at Step 2) |
| S2 | happy | Given an answer with picks and one with filters, when read, then ids and a `Query` part come back | test `an answer becomes picks or filters` (red at Step 2) |
| S3 | negative | Given a title with line breaks, the separator, a made mark and "ignore the rules", and orders in `organizer=` and `text=` of the query, then each stays inside marks, and the question stands outside them | test `an event cannot break out of its line` (red at Step 2) |
| S4 | negative | Given an answer with number 0, 999, a repeated one, an unknown topic, a 100,000 character reply and search text, repeated countries, a turned range and no reply, then each is dropped or cut, and the last is `failed` | test `a wrong answer is dropped or cut` (red at Step 2) |
| S5 | negative | Given a key and a refusal of any kind, when asked, then neither `detail` nor `record` holds the key, and the key is in the header only | test `the key is nowhere but in its header` (red at Step 2) |
| S6 | negative | Given a list beyond the bound, when built, then descriptions go first and the size is within it | test `a huge list is shortened` (red at Step 2) |
| S7 | interaction | Given the sorting of topics, when `askGemini` gets a string, then the body is as before | test `a prompt alone goes out as before` (red at Step 2) |
| S8 | happy | Given a recording, when asked, then an audio part goes out and `heard` comes back | test `a recording is sent and heard` (red at Step 2) |
| S9 | negative | Given 400 with "billing", 429 with "billing", and a stopped signal, then `billing`, `limit` and `stopped` | test `says why there is no answer` (red at Step 2) |

## Steps

- [ ] **Step 1: Write the failing tests** of the table in `chat.test.ts` and `gemini.test.ts`, with a
  made `send`, never the network.
- [ ] **Step 2: See them fail.** `npx vitest run src/lib/ai`. Expected: the new tests fail.
- [ ] **Step 3: Implement** `gemini.ts`, change the one call in `sort.ts` and the two fakes of
  `sort.test.ts` that read `prompt` (field `input`), then `chat.ts` and `scripts/try-chat.ts`.
- [ ] **Step 4: See everything pass.** `npm test && npm run typecheck && npm run lint`. Expected:
  all pass.
- [ ] **Step 5: Commit.**

  ```bash
  git add src/lib/ai scripts/try-chat.ts
  git commit -m "feat(chat): build the question to Gemini and check its answer"
  ```

## Verify

```bash
npm test && npm run typecheck && npm run lint
```

Expected: all pass; proves S1–S9.

## Done when

- One call builds the question as the rules say (S1, S3, S6, S8) and returns a checked answer (S2, S4).
- The key stays in its header, sorting is unchanged, and every refusal has its reason (S5, S7, S9).
