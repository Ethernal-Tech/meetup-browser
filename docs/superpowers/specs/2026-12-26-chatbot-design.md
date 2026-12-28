# Chatbot: ask for events in your own words

Status: approved by the owner on 26 December 2026. The same day, while planning, the owner moved the
field beside the heading and chose that the panel lies over the list (see Approaches). On 27 December
2026, after trying the panel, the owner moved the field under the introduction, and then replaced it
with a floating button, so that everything is entered in the panel. After trying that with their own key,
the owner asked for a field of several lines, a round button, answers to any question and a choice of
the model.

"**Decided**" marks what the owner chose. "**Proposed**" marks a call made while writing, which the
owner can change before approving.

## Intent

People will not want to click through filters. A visitor should be able to say in their own words
what they are after, or how they want to grow, and get the events that fit, shown in the list of the
page. The site has no server, so the visitor's browser asks Google's Gemini with the visitor's own
key.

## Goals

1. **Decided.** A free conversation that can set the filters of the list, or choose events by their
   meaning, when filters cannot say the wish ("AI without crypto", "for a backend developer who
   moves to security"). Follow-ups work ("closer", "something like this one").
2. **Decided.** It recommends events by how the visitor wants to grow, which includes meeting people
   of a field, and says why for each.
3. **Decided.** It plans a period: events that do not overlap, with those close in place and time put
   together.
4. **Decided.** Chosen events can be downloaded for a calendar.
5. **Decided.** "My profile": the visitor describes themselves once.
6. **Decided.** "My list": events kept with a star, and downloaded for a calendar at once.
7. **Decided.** Speaking instead of typing.
8. **Decided.** "Ask about this" on an event.

The same conversation also covers, without code of its own: an overview of a field by month and
place, a plan for a team, and a check for an organizer whether a date clashes with another event of
the list. It answers in the language it is asked in.

## Not in this work

- A server, accounts, a key of ours. The secret `GEMINI_API_KEY` stays the key of the daily topic
  sorting and never goes into the site.
- Comparing the programmes of events, deadlines for talk proposals: the data has neither.
- A letter that asks an employer to pay (**decided**: not chosen).
- Looking things up on the web. Google gives that through the API only for a paid key and asks to
  show its own search suggestions with the answer.
- Streaming of the answer, a saved history of conversations, other AI providers.

## Anti-goals

The work has failed, even if it runs, when:

- the list, the rows of the panel or the calendar file can show an event, a date, a price or a link
  that the data does not have (the words of an answer can be wrong, and the page says so);
- the key goes anywhere but to Google, or is stored while the site shares its address;
- the text of an event can do more than sway which events are chosen and how the answer is worded;
- the list without a key is worse than today.

## Approaches

**How the chat sees the events.**

| Approach | Trade-off |
| --- | --- |
| A. The whole list with every question (**chosen**) | One question, sees everything, understands vague wishes. About 40,000 tokens a question |
| B. The model first names a search, the site sends only what was found | Five to ten times fewer tokens, two or three questions per message, misses what the search misses |
| C. Only what the filters show | Simplest, but the visitor has to click first, which this work is to avoid |

**Where it stands.**

| Approach | Trade-off |
| --- | --- |
| A. A field to type in on the page, the conversation in a panel on the right | Seen at once, but the field takes room at the top of the page, and there are two places to type in |
| B. A floating button and the panel on the right (**chosen**) | Nothing of the list moves, one way in and one field. Less noticeable than a field, and the button lies over a corner of the page |
| C. The conversation above the list | Full width, but pushes the list down |

**Where the way in and the panel stand.** While planning, a field was put beside the heading, so that
the first row of the list stayed at 387 px on a 1280 x 800 screen. After trying it, the owner chose a
row under the introduction, where the first row started at 435 px. After trying that, the owner chose a
floating button, which takes no row.

| Approach | Trade-off |
| --- | --- |
| Floating button; panel over the list, beside it only when there is room (**chosen**) | The top of the page is as without the chat. The open panel covers the right columns |
| Field under the introduction | Reads from top to bottom, but the list starts 48 px lower on a wide screen |
| Field beside the heading | No row is lost, but the top of the page is less tidy |
| Panel always beside the list | Nothing covered, but the list turns into cards below about 1700 px |

## The page

- **Button.** **Decided.** A round floating button with a robot icon alone at the bottom right of the
  list, the one way into the chat, there whenever the panel is not open; "Ask AI" is its name and its
  tooltip. While the panel is away, a tag beside it, part of the button, says "Thinking…", "Answer
  ready" or "No answer". At the end of the page it covers nothing.
- **Panel "Ask AI"**, on the right. Everything is entered here: the key and every question. It holds the
  conversation, the chosen events with their reasons, one field for questions ("Describe what you want
  to find…" before the first one), of several lines that grow with the text (**decided**: Enter sends,
  Shift+Enter makes a new line, and on a phone Enter makes a new line), with a microphone button, "About you", "New conversation", "Remove
  the key" and a close button. Closing keeps the conversations until the page is reloaded.
- **Decided** (28 December 2026). Conversations stand in tabs, and "New conversation" adds one and
  deletes none (an empty one is not doubled). Tabs live only in memory, while the page is open, as the
  key does: the site's address is shared, so nothing is stored. The strip shows from the second
  conversation on, each tab named by its first question and holding its own close button (an X,
  **decided** on 28 December 2026), which drops what that conversation waits for. Those buttons stand
  in the list of tabs, where ARIA allows only tabs; this is accepted and was not tried with a screen
  reader. It follows the ARIA tabs pattern: the arrows, Home and End move between the
  tabs, Delete closes one. Each tab has its own history, typed question and event asked about. An
  answer lands in its own tab, which says "thinking", "answer ready" or "no answer", and a screen
  reader is told which conversation it is; it changes the list as it
  arrives, whichever tab is shown. The key, the model and "About you" are one for all.
- **Decided** (28 December 2026). The form of the key is short and ends with "Save the key", at its
  right edge. What Google does with a free key, that the key is forgotten on reload, and the advice
  not to let the browser save it, stand behind "More"; the box
  of age and billing is always shown. So is one line above "Save the key": with a free key people at
  Google may read or hear what is asked, with the same regional exception as behind "More".
  With the advice out of sight, a visitor may let the browser keep the key, and on a shared address
  another site there could then be offered it. This is accepted, for a shorter form.
- **Decided.** From 1024 px of window width the panel lies over the right side of the list, which can
  still be used. From 1700 px there is room, and the page leaves the panel its own space, so nothing
  is covered. Below 1024 px it fills the screen. The list keeps its form at every width.
- On a phone, "Show in the list" closes the sheet.
- The panel is reachable by keyboard: focus moves into it, Esc closes it and the focus goes back to
  the button, new answers are announced, the microphone says whether it is recording.

## Which model answers

- **Decided** (27 December 2026). The visitor can choose the model, so that a paid plan can be used:
  `gemini-3.5-flash-lite` (the default), `gemini-3.8-flash`, `gemini-helium`, and for paid keys
  `gemini-4-carbon` and `gemini-4-neon`, as Google's docs gave them that day. No other is ever sent.
- The choice, "Model", stands in the key form while there is no key and in the lower part of the panel
  once there is one. With another model than the default it says: "Other models can be slower, and
  Google sets each its own limits and prices. With a paid key each question, which carries the whole
  list of events, is charged." It is kept in memory only, for as long as the page is open.
- Another model than the default has 120 seconds to answer. When it gives no answer for a reason that
  is not the key or the connection, the panel adds that the model may not be open to the key. A 403
  for such a model does not count against the key, and of its limits no day or minute is named.

## What the chat may answer

- Its main work is the events of the list: questions about them, choosing among them, planning, and how
  to use the list.
- **Decided** (27 December 2026). It answers any other question too: a trip to an event, a city, a
  field, anything. Filters and picks only when the question is about the list.
- It does not search the web. Asked for a weather forecast, current prices, flights, hotels, opening
  hours or news, it says that it has none, and may give what is typical and a rough estimate from what
  it knows, marked as rough and possibly out of date.
- **Proposed.** It may add what it knows about a well-known event or field, and says that this is not
  from the list.
- About the events of the list it states no price, venue, hour, agenda, speaker or deadline that the
  list does not have; it says that the event's page has to be checked. Only about a quarter of the
  events have a description, and it does not make one up.
- **Proposed.** It knows the upcoming events only, and says so when asked about past ones.
- **Proposed.** "Near" without a place means Serbia and its neighbours, and the answer says that it
  took it so.

Under the field stands: "The AI can be wrong and sees no live data. Check before you rely on it."

## What an answer can do

The answer is JSON with a fixed form:

- `reply`: plain text;
- `filters`, optional: search words, type, topics, formats, countries, quick places, from, to;
- `picks`, optional: up to 15 events by their number in the list that was sent, each with a reason;
- `heard`: for a recording, the words that were said.

Then:

- Filters are applied to the list at once. They replace the filters that were there, and show as
  chips. Each question says which filters are on, so "closer" can build on them.
- Picks are shown in the list at once, as "AI picks (8)", a chip that can be removed. They take the
  place of the filters. They stand in the address as `pick=<id>`, so a plan can be shared. An id
  that is no longer in the data is left out. With both in one answer, the picks count.
- **Proposed.** "AI picks" and "My list" are views of their own. Choosing a tab, a search, a filter
  or past events leaves them and filters the whole list. Sorting and pages stay within them.
- The browser's Back goes to what was shown before.
- The panel lists the picks with date, title, place and the reason. All but the reason comes from the
  data of the site. Picks on the same days are marked so by the site, not by the model.
- A value that the site does not know, a number out of range or a wrong form is dropped. An answer of
  the wrong form is said to be unreadable.

## The key

As in Grants Assistant:

- Without a key the opened panel shows the form at once, so that the visitor knows before typing that
  a key is needed. A question that is sent without one is kept.
- A password field, a link to Google AI Studio, and a box that must be ticked: "I am 18 or older. In
  the EU, EEA, Switzerland or UK, my key's Google project has billing on, as Google's terms require;
  Google may charge me." The site cannot check this.
- While the site shares its address (`github.io`, or under a path), the key is only in the memory of
  the open page and is gone after a reload. On an address of its own it is kept for the tab, or on
  the device if the visitor asks.
- "Remove the key" forgets it. It never stands in an address or a log.
- A refused key is forgotten. A question that was refused with an older key than the one saved by
  then offers "Ask again".
- It goes only to `generativelanguage.googleapis.com`, which the security policy of the page already
  limits. Requests follow no redirect and send no cookie and no referrer.

## What goes to Google

With every question: the rules of the chat, the upcoming events, the conversation so far, the
filters that are on, today's date, the question or the recording, the profile if there is one, and
which events are in "My list". No location, no time zone, nothing about the device.

Questions are sent with `store: false`. With a free key, Google may still use what is sent and what
is answered to improve its products, and people may read it; in the EU, the EEA, Switzerland and the
United Kingdom the rules of paid use apply. The key form and a new page `/privacy/` say this in plain
words, and that Google offers the API for professional and business use.

## Text of events cannot take over

Titles, organizers and descriptions come from strangers.

- The rules stand apart from the material. The events stand between two lines with a mark that their
  authors cannot know, and the rules say that nothing there is to be followed (as in
  `src/lib/ai/prompt.ts`).
- Each event is one line. Line breaks and the sign that parts the fields are taken out of every
  value, so a title cannot pass for another event or another field.
- The model names events by their number only. The site draws them from its own data.
- `reply` and the reasons are shown as text: no HTML, no Markdown, no links.
- The model has no tools. The worst an answer can do is change what the list shows and say something
  wrong. The calendar file is built from the data only.

**What stays possible:** a text can still try to get itself chosen. The visitor sees the reason and
the event's own page. This risk is accepted.

## My profile, my list, calendar, ask about this

- **About you:** up to 2,000 characters, "Save" and "Forget", kept in the browser. After "Forget"
  the panel says, while any conversation has an answer, that earlier answers may repeat the text until
  those conversations are closed or the page is reloaded (with one conversation: until a reload).
- **My list:** a star on each row and card, a "My list (3)" button by the tabs that shows them,
  upcoming and past. Up to 200, kept in the browser as ids.
- **Proposed.** An event's id can change when another source starts or stops listing it. So the
  daily refresh also publishes the ids of the listings that were merged into an event, a star keeps
  all of them, and a star or a `pick=` finds its event by any of them.
- Both are kept in `localStorage`. While the site shares its address, other sites of the same owner
  can read them. The page says so beside them.
- **Calendar:** "Add to calendar" on the picks and on "My list" downloads one `.ics` file, built in
  the browser from the data: whole days, or with the hour when the data has one; title, city and
  country, the event's address.
- **Ask about this:** a button on each upcoming row and card opens the panel with that event, and
  offers "Who is it for?", "What is similar?", "What else is on near those days?".

## Voice

- The microphone button starts and stops a recording of at most 60 seconds, with "Cancel". The
  browser asks for the microphone the first time. The limit is shown. At 60 seconds the recording
  stops, the microphone is let go and nothing is sent until "Send" or "Cancel" is pressed.
- A recording belongs to the conversation where it began, and can be dropped until it is sent: by
  "Cancel", another or a new conversation, closing the tab or the panel, or a refused key, which is
  said. While it goes on, the ready questions and "Ask again" wait.
- The privacy page says that while the address is shared, the permission for the microphone also
  covers the other sites there.
- The recording goes to Gemini with the question, as WebM, Ogg or M4A, whichever the browser records
  (Safari's MP4 is sent as M4A, which is to be tried). The answer says what was heard, and that stands as the visitor's message, shown as "Google heard:", so a mistake is
  seen.
- The recording is not kept. Later questions send the heard words, not the sound, as a transcript
  between the START and END lines of untrusted text.
- A browser that cannot record shows no microphone.

## Costs and limits

- About 40,000 tokens go in with every question (estimated from the data of 26 December 2026: 1,263
  upcoming events, 136,000 characters). On a paid key with `gemini-3.5-flash-lite` that is about 1 to
  2 US cents a question, from the prices read on 26 December 2026. The limits of a free key are not
  published; each key shows its own in AI Studio. A minute of speech adds about 2,000 tokens.
- The default model is the one that sorts topics, `everydayModel`. The sorting stays on it, whatever
  the visitor chooses for the chat.
- A question has at most 1,000 characters. The last eight exchanges are sent. In each conversation one
  question runs at a time, with "Stop". Nothing is asked again by itself, which would spend the visitor's quota, with one
  exception: when Google is busy (503), the question goes out once more after 3 seconds. After
  60 seconds without an answer the question is given up, or after 120 with another model than the
  default; both attempts share that time, and the second is not made with less than 15 seconds left.
- The list stands first and stays the same through a conversation, so that Google's cache can apply.
  Nothing relies on it.
- Should the list grow beyond 600,000 characters, the descriptions are left out first, then the
  latest events, and the model is told so.
- Each reason for no answer is said in words: the key is refused (the form comes back), the day's or
  the minute's limit is used up, Google is busy, billing is needed where the visitor is, no
  connection.

## How it is tested

- **Logic** (`npm test`, no network): what is sent (one line per event, marks, size bound), reading
  hostile answers, when a key may be stored, the calendar file (escaping, last day, hours), marking
  the same days, `pick=` and "My list" in the query, the profile store.
- **Browser** (`npm run e2e`, made-up events, requests to Google answered by the test): no key, the
  form, the answer in the list, chips and Back; key refused and limit; removing the key; nothing
  stored on a shared address; an event whose title holds markup and instructions shows as text; no
  request to another host, and none to Google before the visitor sends; calendar download; a made
  microphone; the panel at phone width.
- **With a real key** (the owner, on their own computer): a written list of about ten questions, in
  Serbian and English, with what a good answer does, among them one against an event with planted
  instructions. This also settles what was not tried while designing: that Google takes the history,
  the rules, the answer's form and the recording together, and how long an answer takes.

## Constraints

- A static export on GitHub Pages; free and not commercial; no new runtime dependency.
- The security policy of `scripts/policy.mjs` is not loosened.
- The repository is public.
- Page text, code and documents in English.

## Order of delivery (proposed)

One pull request each:

1. The conversation: key, button, panel, filters and picks, `/privacy/`, README.
2. My profile.
3. My list and the calendar.
4. Ask about this.
5. Voice.

The first is tried with a real key before the others are built.

## Done when

- At 1280 x 800 the first row of the list starts higher than 400 px.
- Without a key the list works as today, and nothing goes to Google.
- A question can end in filters or in picks that the list shows, and Back undoes it.
- `npm test`, `npm run e2e`, `npm run typecheck` and `npm run lint` pass.
- The owner has tried the questions with their own key and accepts the answers.

## Left to the builder

The components and their names, the exact wording not quoted here, the wording of the rules for the
model, its thinking level and the length of its answers, the form of the lines of events, and how the
one place that calls Gemini takes history and recordings.
