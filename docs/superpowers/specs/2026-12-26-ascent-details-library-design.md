# Ascent: event details and a library of free books

Status: approved by the owner on 26 December 2026.

"**Decided**" marks what the owner chose on 26 December 2026. "**Proposed**" marks a call made while
writing, which the owner can change before approving.

## Intent

A visitor should be able to judge an event without leaving the site, and find complete free books on
the same topics in the same place.

## Goals

1. **Decided.** A panel with the details of an event, built first.
2. **Decided.** A tab with a large catalogue of free books, read by itself from open sources.
3. **Decided.** The title of the site becomes "Ascent". The repository and the address stay.

## Not goals, and what would be a failure

- No book file is stored or served by us, no accounts, no ratings of our own visitors.
- No DOAB in the first version (**Decided**), no list of books picked by hand. The chatbot has its own
  design.
- It is a failure if a detail is guessed (above all a price), if the library links to a copy its
  author did not allow, if a page is read whose owner forbids it, or if the panel is mostly empty
  boxes.

## What we measured on 26 December 2026

- 1375 events shown. 23% have a description, none has a known price, 4% name the organizer.
- 60 conference sites, one page of each: 59 readable, 49 with a description in the page head, 22 with
  structured data about the event, 9 with a price there.
- Open Textbook Library: 1932 books, 1783 in English, 1910 with a PDF, 1225 rated.
- OpenStax: 84 books, 10 of them with no licence in its data.
- Free Programming Books: about 2500 links, 145 of them to archive.org.
- Few titles are about sales, negotiation, security or green energy. An automatic catalogue will be
  thin there.

## Approaches

**Details.** (a) Show only what we have now: no new reading, and the panel is nearly empty. (b) Read
the organizer's page at the daily refresh and keep what it says about itself. (c) Let the AI
summarise the page: richer, but it can invent facts and it uses the free quota. **Proposed: (b).**

**Library.** (a) A short list picked by hand: the best books, much work to keep. (b) A large catalogue
read by itself: many books, weaker control of quality and topics. (c) Both. **Decided: (b)**, with the
Open Textbook Library, OpenStax and Free Programming Books.

## Event details

### What is read

- The page an event links to, by the job that reads the sources, the way the pages of dev.events are
  read today: each once, remembered in the cache of the job, tried again after a week when it failed,
  with a limit on the pages and the time of one run.
- From it only: the description and the price of the structured data about the event, else the
  description in the page head. The description is plain text, as short as today's excerpts.
- A price is shown only when the page states it as data. **Proposed:** "Free" when every offer is 0,
  "Paid" when every offer is above 0, else none. An amount only when there is exactly one, with its
  currency.
- **Proposed.** One page can serve several events. Its structured data counts only for the event that
  starts on the same day, and its head description only when no event with another title links to the
  same address.
- Not read: meetup.com, and every site under "Only with permission" or "Not used" in
  `docs/sources.md`. A site whose `robots.txt` forbids the page is left alone.

### Safety

The addresses come from other people's lists, and the job runs in our CI.

- Only https. A redirect is followed at most three times, and each step must pass the same rules.
- An address that leads to a private, local or link-local network is refused.
- A page is cut off at 1 MB. What is read is never shown as HTML and never passed to a command.

### What the visitor sees

- **Proposed.** An event has a "Details" button only when the panel says more than its row: a
  description, a price, an organizer or a venue. The panel is a sheet at the side, the whole screen on
  a phone.
- **The limit of this.** Nearly every meetup links to meetup.com, which we do not read, so meetups get
  no details. The panel helps with conferences.
- It shows what exists, and nothing else: title, days, place with its map link, format, topics,
  organizer, price, description, sources, and "Open the organizer's page". A description and a price
  that we read there say "From the organizer's page".
- Esc closes it and the focus returns to the button. The address of the page names the open event, so
  that it can be shared.
- What was read is published in a file of its own, loaded when the first panel is opened, so that the
  list loads as fast as today.

### A risk that the owner accepts with this design

A site that shows its description in the page head means it for previews of links, but it has not
licensed it to us. We show a short excerpt with a link to the page, name it as the organizer's, and
stop when asked. `docs/sources.md` says so. This is our reading, not legal advice.

## Library

### Sources

| Source | How | Licence of what we take |
| --- | --- | --- |
| Open Textbook Library | its JSON, one page a second | site content CC BY 4.0: credit and link |
| Free Programming Books | two Markdown files | CC BY 4.0: credit and link |
| OpenStax | its JSON | **to be read before its reader is written**; only facts and a link, and left out if its terms do not allow that |

**Proposed.** The books are read once a week, not once a day. Only books in English. The same
licence rules of `docs/sources.md` apply as for events: a source is read only when it stands under
"Used".

### A book

Title, authors, year, topics, licence or none, links (PDF, ebook, read online), a short description,
the rating of the Open Textbook Library with the number of reviews, and the source.

- **Proposed.** Topics are those of the events. A fixed table maps the subjects of each source to
  them, and the words of the title add to it. A book with none of our topics is left out, such as one
  on nursing or biology. The AI is not asked. A topic of a domain, such as health or fintech, is given
  only to a book that also has a topic of technology, as for events, which get it only for digital
  work. So the domains will hold few books.
- **Proposed.** A link to archive.org, or to a host on our own list of refused ones, is dropped.
  `data/library-excluded.json` names books to leave out, and each book has a link to report it.
- The same book from two sources is shown once.

### What the visitor sees

- Two tabs under the title: "Events" and "Library".
- The library has a search, filters by topic and format, sorting by rating, year and title, and pages.
  Its choices stand in the address, as for events. A topic with no book is not offered.
- A book links to its PDF and to its page at the source. Nothing is downloaded through us.
- The books are a file of their own, loaded only on that tab.

## Name

**Decided.** "Ascent", **proposed** with the line "Events and books to grow". It changes with the pull
request that adds the library. We have not checked whether others use the name.

## Order

Each is a pull request that the owner merges.

1. Reading the organizers' pages.
2. The panel.
3. Reading the book sources, with the number of books per topic.
4. The tab, the new name, the README.

## Tests

As today: each reader and rule is tested with saved examples and no network, the panel and the tab in
a browser, and `npm run sources:check` shows what each source gives.

## Left to the builder

The layout of the panel and of the book list, the limits of one run, the table from subjects to topics
beyond the rules above.
