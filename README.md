# Ascent

Events and books to grow. Browse meetups and conferences on software, AI, blockchain, security,
marketing, sales and startups, ask AI about them with your own Gemini key, and find free books on the
same topics. The site has two tabs, "Events" and "Library".

The list of events has a tab for meetups and one for conferences, filters with counts in the column headers (in one panel on narrower screens), search, sorting and pages.
What it shows stands in the address, so that it can be shared. Times are in the visitor's zone.

"Details" under an event opens a panel with what the site knows about it, at the side of a wide screen
and over the whole of a phone, with an address of its own. Once a day the organizers' pages are read
for a short description and whether the event is free or paid, never for an amount. The panel marks what
comes from such a page. [docs/sources.md](docs/sources.md) says what may be read.

There is no server: the page is only files on GitHub Pages. It is made like
[Grants Assistant](https://github.com/Ethernal-Tech/grants-assistant).

## Ask AI

The round robot button ("Ask AI") at the bottom right of the list opens a panel. Say there what you are after or how
you want to grow. The answer sets the filters of the list or picks events and says why. Back returns
to what was there before.

The events are its main work, but you can ask it anything, such as how a trip to a conference might go.
It does not search the web: it has no weather forecast, current prices or opening hours, only what is
typical as far as it knows. The AI can be wrong: check before you rely on it.

You need your own Gemini API key from [Google AI Studio](https://aistudio.google.com/apikey), and to
be 18 or older. In the EU, the EEA, Switzerland and the United Kingdom, Google's terms ask for a key
of a project with billing turned on. Without a key the list works as before.

Under "Model" you can choose which model of Google answers, such as one that needs a key of a project with billing.
The default is `gemini-3.5-flash-lite`. The choice is not kept after you reload the page.

Your browser sends each question straight to Google, with the key, the conversation, the list of
upcoming events, the filters and picks that are on, what you saved under "About you", and today's
date. While the site shares its address (on github.io, or under a path), the key is only in the memory
of the open page. The page `/privacy/` of the site says it all.

[docs/chatbot-questions.md](docs/chatbot-questions.md) has questions to try it with.

## Library

The tab "Library" lists complete books that are free to read, on the topics of the events. A search
over titles and authors, filters by topic and by format (PDF, eBook, read online), sorting by rating,
year or title, and pages of 25 stand in the address, so that they can be shared. Each book links to
where it is published: no book file and no cover is downloaded or kept here. "Report this book" opens
an issue with its id.

The books are from three sources:

- [Open Textbook Library](https://open.umn.edu/opentextbooks/),
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/),
- [OpenStax](https://openstax.org/), where each book has its own licence,
- [Free Programming Books](https://github.com/EbookFoundation/free-programming-books),
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

`npm run books` reads them and remembers the books in `.books/`, and `npm run data` then writes
`public/data/books.json` from that folder without asking a source. The textbook library asks for 120
seconds between two requests, so a run reads at most 25 of its pages and can take most of an hour
(`BOOKS_PAGES=2 npm run books` reads two). `.github/workflows/books.yml` runs it once a day, and
[docs/sources.md](docs/sources.md) says what is taken and how a book is removed.

## Run it on your computer

You need Node.js 22.

```bash
npm ci
npm run dev    # http://localhost:3100
```

| Command | What it does |
| --- | --- |
| `npm test` | Tests of the logic. They never use the network. |
| `npm run e2e` | Tests in a real browser, which answer for Google themselves. First: `npx playwright install chromium`. |
| `npm run typecheck`, `npm run lint` | Checks of the code. |
| `npm run sources:check` | Reads every source and shows what it gives today. It changes nothing. |
| `npm run data` | Reads every source of events and the pages of organizers, and writes `public/data/events.json`, `past.json` and `details.json`, and `books.json` from `.books/`. |
| `npm run books` | Reads the next part of the books into `.books/`. See [Library](#library). |
| `npm run build` | Writes the site to `out/`. Set `NEXT_PUBLIC_SITE_URL` to its address, and `NEXT_PUBLIC_BASE_PATH=/name` when it is not at the root of that. |

`.github/workflows/site.yml` checks every pull request, publishes `main`, and reads the sources anew
every day. For that, GitHub Pages
must be on in the settings of the repository, with "GitHub Actions" as its source.

## Sources

One event that several sources list is shown once, and names all of them. A source that cannot be
read, or suddenly lists less than half of what it did, keeps its earlier events. An event that is over
stays for twelve months, also when it is no longer listed, unless it lasts longer than a month.

`data/local-events.json` is our own list of events in Serbia. Each entry has `title`, `kind`
(`conference` or `meetup`), `startsAt`, `country` (always `RS`) and `url`, the organizer's own page.
It may have `endsAt`, `city`, `venue`, `format` (`in-person`, `online` or `hybrid`), `organizer` and `topics`.
Days are written as `2027-03-12`, and an entry without `endsAt` lasts one day. An entry shows at once, also without topics;
the AI may later hide one that is about none of them. The file is the truth: an entry that is removed
from it is gone, so keep those of the past year. Facts only, checked on the organizer's page, and
nothing from a source that [docs/sources.md](docs/sources.md) does not allow.

An event that only ccfddl, conferences.databio.org, the robotics list, ethereum.org or the agencies
of the European Commission list is shown once the AI has given it a topic. Without `GEMINI_API_KEY`
those events stay hidden.

## Topics

The topics stand in three groups, Technology, Domain and Business, which narrow each other: AI with
health lists what is about both. A topic of a domain is given only to an event about digital work in it.

Once a day, Gemini names the topics of new events, and `scripts/topics.json` remembers them. For this
the repository needs the secret `GEMINI_API_KEY`, and a free key is enough. An event that it has not
been asked about gets the topics that its source and its own words name, but none of a domain. Of each event, its title,
organizer, excerpt and the topics of its source are sent to Google; all of that is public. A text of
an event could steer an answer: delete the line of an event from `scripts/topics.json` to have it
asked about again.

[docs/sources.md](docs/sources.md) says which sources may be read, and why.

## Licence

[MIT](LICENSE) for the code. The Ethernal name and logo are not part of it.
