# Meetup Browser

Browse meetups and conferences on software, AI, blockchain, security, marketing, sales and startups,
and ask AI about them with your own Gemini key.

The list has a tab for meetups and one for conferences, filters with counts in the column headers (in one panel on narrower screens), search, sorting and pages.
What it shows stands in the address, so that it can be shared. Times are in the visitor's zone.

"Details" under an event opens a panel with what the site knows about it, at the side of a wide screen
and over the whole of a phone, with an address of its own. Once a day the organizers' pages are read
for a short description and whether the event is free or paid, never for an amount. The panel marks what
comes from such a page. [docs/sources.md](docs/sources.md) says what may be read.

**It is being built.** The chatbot is not there yet.

There is no server: the page is only files on GitHub Pages. It is made like
[Grants Assistant](https://github.com/Ethernal-Tech/grants-assistant).

## Run it on your computer

You need Node.js 22.

```bash
npm ci
npm run dev    # http://localhost:3100
```

| Command | What it does |
| --- | --- |
| `npm test` | Tests of the logic. They never use the network. |
| `npm run e2e` | Tests in a real browser. First: `npx playwright install chromium`. |
| `npm run typecheck`, `npm run lint` | Checks of the code. |
| `npm run sources:check` | Reads every source and shows what it gives today. It changes nothing. |
| `npm run data` | Reads every source and the pages of organizers, and writes `public/data/events.json`, `past.json` and `details.json`. |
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
