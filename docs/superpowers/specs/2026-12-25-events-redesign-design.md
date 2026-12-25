# Events redesign: calmer filters, domain topics, more sources

Status: approved by the owner on 25 December 2026.

"**Decided**" marks what the owner chose. "**Proposed**" marks a call made while writing, which the
owner can change before approving.

## Intent

The site should help people in technology and business, mostly in Serbia and the region, find events
worth going to. The owner builds software and consults on digital technology, so the interesting
events are where a pressing problem of some domain meets software.

Today the page is overwhelming: 23 controls stand before the first event, and at 1280 x 800 the first
row starts at 556 px. Of 1094 upcoming events 2 are in Serbia, 4 are about marketing and 1 about
sales.

## Goals

1. **Decided.** Filters stand in the column headers. Above the table stay the kind tabs, the search,
   the chips of active filters and two shortcuts: "Serbia & region" and "Next 30 days".
2. **Decided.** No city filter and no organizer filter. No organizer column.
3. **Decided.** New topics: Green energy, Climate & environment, Health, Industry, Robotics &
   physical AI, Regulation & compliance, Supply chain & traceability, Digital identity & e-government.
4. **Decided.** New sources: EU agency feeds, ccfddl, databio, the robotics list, and our own list of
   local events.
5. **Decided.** All findings of the UX review of 25 December 2026, listed below.
6. **Decided.** A place links to Google Maps. A visitor can choose a light or a dark theme.

## Not in this work

- The chatbot (**decided**: after this work). The secret `GEMINI_API_KEY` stays what it is now, the
  key of the daily topic sorting. It never goes into the site.
- Paid or key-only event APIs, and any source whose terms refuse us.
- Agriculture and smart cities as topics. Defence and dual-use.
- Accounts, a server, notifications.

## Anti-goals

The work has failed, even if it runs, when:

- more topics and sources put more controls above the table;
- an event is republished against the terms of its source;
- a medical or environmental congress without a digital angle fills the list.

## Approaches

**Filters.**

| Approach | Trade-off |
| --- | --- |
| A. Filters in column headers, one panel where there are no headers (**chosen**) | What the owner asked for. Two presentations of the same filters to keep in step |
| B. One "Filters" panel at all widths | Simpler to build, but no filter per column |
| C. Keep today's rows and fold most under "More filters" | Smallest change, the page stays a control panel |

**Topics.**

| Approach | Trade-off |
| --- | --- |
| A. One Topics menu in three groups, choices of different groups narrow each other (**proposed**) | Gives "Health and AI" in two clicks and adds no control |
| B. One flat list of 21 topics, any choice counts | No new logic, but cannot express an intersection |
| C. Separate Technology and Domain columns | Clear, but one column more in a full table |

**Sources.**

| Approach | Trade-off |
| --- | --- |
| A. Openly licensed data now, a hand-checked list for Serbia (**chosen**) | Lawful and free. Few local meetups until the list grows or a permission comes |
| B. Ask organisers for permission first | Better local coverage, waits on others |
| C. Paid aggregator APIs | Their terms forbid keeping the data in a public file or repository, as we do |

## Filters and table

### From 1280 px

| Header | Its menu holds | Sorting words |
| --- | --- | --- |
| When | Upcoming or Past; Today, 7 days, 30 days; From, To | Soonest first, Latest first |
| Event | Language | A–Z, Z–A |
| Type | nothing, the tabs do it | A–Z, Z–A |
| Topics | the three groups | A–Z, Z–A |
| Format | the formats | A–Z, Z–A |
| Place | Online, Serbia & region, Europe, then countries | Country, then city |
| Source | the sources, and "Event page on" (**proposed**, it has no column) | A–Z, Z–A |
| Price | the prices; the column shows only when an event states one | A–Z, Z–A |

- A header with a filter shows an icon, marked when active by more than colour. The header row is
  sticky. The "Sort by" row goes away.
- Choices inside one menu add up. Menus narrow each other. In the Topics menu the three groups also
  narrow each other. In the Place menu "Online" and countries add up.
- All topics and formats are always listed, with 0 where nothing matches. No header filter vanishes.
- Online events without a country read "Online", not "Not stated".
- The organizer, when known, stands in the grey line under the title.
- Old addresses with `city=` or `organizer=` still filter and show a removable chip.

### Below 1280 px

One panel, opened by a "Filters" button that shows whether it is open. It has the same groups, names
and order as the headers, expanded in place, with a sticky bar "Show N events" and "Clear". The
breakpoint moves from 1024 to 1280 px. A sort control stays, with the sorting words above.

Cards show three lines under the title: date; place or "Online"; "type · topics". Format shows only
when it adds something, such as "Hybrid". The source moves to the grey line.

### States

- No result: the headers stay. Each active filter is offered for removal with the number of events
  that would bring back, plus "Clear all filters".
- Past is a choice "Upcoming / Past", not a checkbox. A To before today offers the past events. A To
  before From says so beside the fields.
- "Clear all filters" keeps the sort order and moves the focus to the result count, not to the search.
- One line by the count, while the data lacks them: "Venue, start time and price are on each event's
  page."
- "Not sorted" becomes "No topic yet", also in the notice about hidden events.

## Place and theme

- A place links to `https://www.google.com/maps/search/?api=1&query=<venue, city, country>` in a new
  tab, and its accessible name says so. "Online" is text. No source gives a venue today, so the map
  opens on the city. A reader fills `venue` where its source has one.
- Header control "Theme: System / Light / Dark", System by default, remembered in the browser and
  applied before the first paint. The logo follows the choice. The page's content security policy
  allows inline scripts only by hash, which the build must keep true.

## Topics

| Group | Topics |
| --- | --- |
| Technology | Software engineering, AI & data, AI-assisted coding, Blockchain & Web3, Cybersecurity, Cloud & DevOps, Product & design, **Robotics & physical AI** |
| Domain | Fintech, **Health**, **Green energy**, **Climate & environment**, **Industry**, **Regulation & compliance**, **Supply chain & traceability**, **Digital identity & e-government** |
| Business | Digital marketing, Sales, Entrepreneurship & startups, Leadership & career, Networking |

- "Vertical AI" is AI & data together with a domain (**decided**).
- **Decided.** A domain topic is given only when the event is about digital technology or software in
  that domain. The AI alone gives domain topics, never the keywords or the tags of a source.
- **Proposed.** An event of any new source stays hidden until the AI has answered for it. Today an
  event that the AI has not been asked about is shown; only one with no topic at all is left out.
  **Decided** while planning: entries of our own list show at once, because the owner has checked
  them, and a later AI answer of no topic hides one.
- **Proposed.** An event may have four topics instead of three. The check of `topics.json` in
  `.github/workflows/site.yml` allows three today and must follow.
- Every event is asked about again, else the 300 already sorted never get the new topics. At most
  1200 events are sorted a day and Google sometimes answers 503, so this takes several days.

## Sources

| Source | Licence | Brings | Care |
| --- | --- | --- | --- |
| RSS of CINEA, EIC, DG Energy, Clean Hydrogen | CC BY 4.0 | energy, climate, startups | `pubDate` is not the event's date: read it from the event's page. An event without a sure date is left out, and a feed that gives none is dropped |
| [ccfddl](https://github.com/ccfddl/ccf-deadlines) `allconf.yml` | MIT | academic AI, software, security | Dates are free text. Use the YAML, the ICS holds paper deadlines |
| [databio](https://conferences.databio.org/) | CC BY 4.0 | health and biotech | Use its API |
| [Robotics list](https://github.com/torydebra/AwesomeRoboticsConferencesAndSchoolsList) JSON | GPL-3.0, risk accepted by the owner | robotics | Keep the notice |
| [ethereum.org repository](https://github.com/ethereum/ethereum-org-website) `editions.json` (**proposed**) | MIT | blockchain conferences | The repository only: the website's terms forbid robots |
| Our own list for Serbia (**decided**) | facts and a link | local events | A file in the repository. Claude gathers the entries, the owner checks them before they are published. No least number |

These licences were read by a research agent on 25 December 2026. Each is read again when its reader
is written, and `docs/sources.md` and the credits on the page get the new source.

Heapspace and Balkan Green Energy News would add the most local events and need permission. Asking is
the owner's step and is not part of this work.

A source that is our own list may be empty without failing the refresh. Today a source with no
usable event counts as broken.

## Review findings included

Besides what stands above: choices of place add up, zero counts stay, the empty result offers a way
out, past events and date ranges are clear, sorting is in one place and in plain words, sorting by
place says it is by country, shorter cards, the focus after clearing, the open state of the Filters
button (no hover fill that stays after a tap), and the wording "No topic yet".

## Order of delivery (proposed)

One pull request each, in this order:

1. Filters, table, cards and states.
2. Theme and map links.
3. Topic groups and new topics.
4. New sources and the list for Serbia.

## Done when

- At 1280 x 800 only the tabs, the search, the two shortcuts and active chips stand between the page
  heading and the table, and the first row starts higher than 400 px.
- At 390 px every filter is reachable through the panel, and the page has no sideways scroll.
- "AI events in Serbia or nearby in the next month" and "cybersecurity conferences in Germany" each
  take at most four actions from the start page, typing in the search counting as one.
- `npm test`, `npm run e2e`, `npm run typecheck` and `npm run lint` pass.
- Every new source is in `docs/sources.md` with its licence, and `npm run sources:check` reads it.

## Left to the builder

The components of menus and panel, the icons, the ids of new topics (lower case and hyphens, at most
20 characters), the exact wording not quoted here, and how each reader parses its source.
