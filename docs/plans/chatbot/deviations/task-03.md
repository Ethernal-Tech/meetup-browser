# Task 03 deviations

- Decided (class 4): the ids of the picks on screen are turned through `idsOf` into event ids before they go to `askChat` as `shown`. Evidence: `askChat` in `src/lib/ai/chat.ts` numbers events by `event.id` only. Undo: restore the Consumes line.
- Decided (class 4): the key form offers "Remember on this device" where the address is not shared. Evidence: the spec, "The key": on the device if the visitor asks. Undo: drop the box and the sentence.
- Decided (class 3): `saveKey` returns `false` only for a key that the pattern refuses. Evidence: the index gives the return type and no meaning. Undo: change `key.ts` and its test.
- The key form is built as planned. Why: asked before it was built. Approved by: the owner.
- Decided (class 3): `isShared` gets `NEXT_PUBLIC_SITE_URL` as the address, so the dev server keeps the key in memory only. Evidence: the rule names an empty address as shared, and the workflow sets that variable. Undo: pass `window.location.href` in `src/lib/ai/key.ts`.
- Decided (class 3): an answer that would leave the list as it is adds no history entry and keeps the page. Evidence: Back would otherwise do nothing visible. Undo: drop the `toSearch` comparison in `use-chat.ts`.
- Decided (class 3): from 1700 px the header and footer get the padding too, not only `main`. Evidence: the spec says nothing is covered, and the theme switch would be. Undo: narrow the selector in `globals.css`.
- Decided (class 3): a header filter menu ends where the open panel begins; `column-menu.tsx` joins Touches. Evidence: computed from the column widths, not observed. Undo: revert that file.
- Decided (class 3): an "Ask AI" button stands by the field, "Show chat" after closing, and "Ask again" under the last failed question unless the key was refused. Evidence: S14 and S15. Undo: `ask-field.tsx`, `chat-panel.tsx`.
- Decided (class 3): picks in the panel are ordered by first day, and "Show in the list" stands only under the last answer that changed the list. Evidence: the list sorts picks by date. Undo: `pick-list.tsx`, `chat-panel.tsx`.
- Decided (class 3): below 1024 px, opening the panel focuses the panel itself, not a field. Evidence: a focused field would bring up the phone keyboard over the answer. Undo: `focusStart` in `chat-panel.tsx`.
