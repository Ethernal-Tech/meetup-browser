# Task 04 deviations

- Decided (class 4): "About you" opens by a button with `aria-expanded`, not `<details>`, and its content is there only while open. Evidence: `reachable` in `chat-panel.tsx` does not list `summary`. Undo: restore the task file's line.
- Decided (class 3): the button stands in the header of the panel and the section right under it. Evidence: task 03's note to put it where it costs least; the foot of the panel is tall, and the scroller moves to the latest answer. Undo: move the section in `chat-panel.tsx`.
- Decided (class 4): `useChat` holds the unsaved text and whether the section is open. Evidence: the panel unmounts when closed. Undo: restore the task file's line.
- Decided (class 3): `saveProfile` returns `false` when the text is held only for the visit, and the section has its own words for that and for a refused removal. Evidence: the task file asks that the visitor is told. Undo: restore the task file's lines.
- Decided (class 4): the sentence about other sites of the same owner shows only while the address is shared. Evidence: the spec, "My profile, my list, calendar, ask about this"; `isShared` in `key.ts`. Undo: show it always.
- Decided (class 4): the "no string" of S2 is faked in the test, and S3 checks only `meetup-profile`. Evidence: `getItem` returns a string or null, and storage also holds `theme`. Undo: none needed.
