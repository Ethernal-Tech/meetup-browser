# Task 04 deviations

- Decided (class 4): "About you" opens by a button with `aria-expanded`, not `<details>`, and its content is there only while open. Evidence: `reachable` in `chat-panel.tsx` does not list `summary`. Undo: restore the task file's line.
- Decided (class 3): the button stands in the header of the panel and the section right under it. Evidence: task 03's note to put it where it costs least; the foot of the panel is tall, and the scroller moves to the latest answer. Undo: move the section in `chat-panel.tsx`.
- Decided (class 4): `useChat` holds the unsaved text and whether the section is open. Evidence: the panel unmounts when closed. Undo: restore the task file's line.
- Decided (class 3): `saveProfile` returns `false` when the text is held only for the visit, and the section has its own words for that and for a refused removal. Evidence: the task file asks that the visitor is told. Undo: restore the task file's lines.
- Decided (class 4): the sentence about other sites of the same owner shows only while the address is shared. Evidence: the spec, "My profile, my list, calendar, ask about this"; `isShared` in `key.ts`. Undo: show it always.
- Decided (class 4): the "no string" of S2 is faked in the test, and S3 checks only `meetup-profile`. Evidence: `getItem` returns a string or null, and storage also holds `theme`. Undo: none needed.
- The rules of the question say that search words are never taken from the profile, with a test (S17), though `chat.ts` and `chat.test.ts` are not in Touches. Why: the words of the filter go into an address that may be shared, and task 01's security review asked to weigh this. Approved by: the user.
- `README.md` names the profile among what goes with a question, though it is not in Touches. Why: it says that it tells what is sent. Approved by: the user.
- Decided (class 3): with no key, opening the section scrolls the conversation so that "Save the key" stays in view, and scrolls back on close. Evidence: the section is 227 px and the button had 3 px to spare at 1280 x 800. Undo: remove the second layout effect in `chat-panel.tsx`; S19 then fails.
- Decided (class 3): the profile field stays three rows and does not grow. Evidence: growth would push "Save the key" out again. Undo: `about-you.tsx`.
- Decided (class 3): a late key refusal takes no focus from anywhere in the section. Evidence: S10. Undo: the `[data-about]` line in `chat-panel.tsx`.
- Decided (class 3): when the text is held only for the visit, the section still says "It is sent to Google with each question." and drops the sentence on other sites. Evidence: nothing is stored for them to read. Undo: `about-you.tsx`.
- Decided (class 3): after a refused removal it says "Your browser may still keep it.", without the sentence that it is kept and sent. Evidence: that sentence would be false. Undo: `about-you.tsx`.
- Decided (class 3): when a write is refused, the old stored profile is removed if the browser allows it. Evidence: S6, the old one must not come back. Undo: the `removeItem` line in `saveProfile`.
- Decided (class 3): `forgetProfile` returns `false` when removal is refused, and `profile.ts` also exports `currentProfile` and `useUnkept`. Evidence: S7 and S13. Undo: `profile.ts` and its callers.
- Decided (class 3): `cut` of `chat.ts` is exported rather than copied. Evidence: S4 needs the same cut. Undo: copy it into `profile.ts`.
- Decided (class 3): the words of the S17 rule, of the two additions to `/privacy/` and of the line in the README. Evidence: S17 and S18 assert them. Undo: edit the strings and their assertions.
- Decided (class 3): the "About you" button looks chosen while the section is open. Evidence: the site's look of a chosen chip. Undo: `chat-panel.tsx`.
