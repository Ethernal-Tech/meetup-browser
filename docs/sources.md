# Where the events may come from

What the terms of each source say about a script that reads it once a day and shows the title, date,
place, a short excerpt, a link back and the name of the source. Read on 25 December 2026. This is our
reading, not legal advice.

A source is read only when it stands under "Used". Everything else needs the permission of its owner,
except the "Pages of organizers" and the "Books" below. One site gets at most one request in a second,
and open.umn.edu at most one in 120 seconds. `npm run sources:check` shows what each source of events
gives.

## Used

| Source | Why | What we must do |
| --- | --- | --- |
| [confs.tech](https://github.com/tech-conferences/conference-data) | MIT licence | Keep the copyright and permission notice |
| [OWASP events](https://github.com/OWASP/owasp.github.io) | CC BY-SA 4.0 | Credit the source, link the licence, say that we shortened the text. What we change keeps the licence |
| [Linux Foundation events](https://events.linuxfoundation.org/) | [Terms](https://www.linuxfoundation.org/terms): content under CC BY 3.0 | Credit the source, link the licence, say that we shortened the text |
| [developers.events](https://github.com/scraly/developers-conferences-agenda) | The data is CC BY-NC 4.0, and this site is free and without advertisements | Credit the source, link the licence, say that we changed the form. It must go before this site ever earns money |
| [dev.events](https://dev.events/) | No terms found. `robots.txt` allows its pages to be read. The owner of this project accepted the risk on 25 December 2026, for the lists and for the page of each event | Take only facts: name, day, place and address. Never its descriptions. The page of an event is read for one address: where its "Visit" link leads, so that a visitor goes straight there. Name the source, and stop when asked |
| [ccfddl](https://github.com/ccfddl/ccf-deadlines) | MIT licence | Keep the copyright and permission notice |
| [conferences.databio.org](https://conferences.databio.org/) | The data is [CC BY 4.0](https://github.com/databio/conferences/blob/main/LICENSE-data), and the site asks to be read through its API | Credit the source, link the licence, say that we changed the form |
| [Awesome Robotics Conferences](https://github.com/torydebra/AwesomeRoboticsConferencesAndSchoolsList) | GPL-3.0 | Credit the source and link the licence. The list as we change it keeps the licence |
| [ethereum.org events](https://github.com/ethereum/ethereum-org-website) | The repository has the MIT licence. It is read from there only, never from the website, whose terms forbid robots | Keep the copyright and permission notice |
| [European Commission agencies](https://commission.europa.eu/legal-notice_en): CINEA, the European Innovation Council, DG Energy and Clean Hydrogen | Their feeds and event pages. The legal notice licenses the content of the EU under CC BY 4.0 | Credit the source, link the licence, say that we shortened the text. No images. At most 30 pages of each feed, one a second for each site |
| [Our own list](../data/local-events.json) of events in Serbia | Facts that we write down ourselves, each with a link to the organizer's own page. Nothing from a source under "Only with permission" or "Not used" | Check them by hand, on the organizer's page |

## Pages of organizers

The job that reads the sources also reads the page that an event to come links to: once, again after
30 days, or after 7 when it could not be read. It takes from it only

- a short excerpt, at most 300 characters of plain text, of what the page says about the event: the
  description of its structured data, else the one in its head. An event that has a description from
  its source keeps that one. A page whose `robots` meta tag says `nosnippet`, `none` or
  `max-snippet:0` gives no description.
- the price, only when the structured data state it: "free" or "paid", never an amount or a
  currency. Once an offer has ended, never "free".

Structured data count only when they are about one event of that day and name it as we do, the year
aside. A head description is not used for an address that events of other names have had, also past
ones.

Both are shown as the organizer's, with a link to the page. Only public `https` pages are read, that
`robots.txt` allows. Never read: the sites under "Only with permission", "Not used" and "Not decided",
and dev.events, whose descriptions we do not take.

The organizers have not licensed this excerpt to us. A description in the head of a page is there for
previews of links, which is how we use it. This is our reading, not legal advice. The owner of this
project accepted the risk on 26 December 2026. An organizer who asks is left out by adding their site
to [`scripts/refused.ts`](../scripts/refused.ts); what was read of it before is dropped on the next
run.

## Books

Read on 27 December 2026. The [Open Textbook Library](https://open.umn.edu/opentextbooks/) publishes
its content under [CC BY 4.0](https://open.umn.edu/opentextbooks/license.xml), and its
[`robots.txt`](https://open.umn.edu/robots.txt) asks for 120 seconds between requests. A job of its
own, `books.yml`, reads its JSON once a day: at most 25 pages, and never more than one request in 120
seconds.

Of an English book on our topics it takes the title, authors, year, licence, subjects (to choose our
topics), rating and number of reviews, a short excerpt of the description, and links. It stores and
publishes no review and no biography, and downloads no book and no cover. Where a book is shown, we
name the Open Textbook Library as its source, link the page of the book there and the licence, and say
that we shortened the text.

A book that the library no longer lists stays for a while. It leaves when a round ends that did not
see it, as the round before did not, unless that round saw fewer than half of the books or passed a
page over. In any case it leaves when a round ends more than 30 days after it was last seen, provided
a page of the library was read in the last 30 days.

[OpenStax](https://openstax.org/) and
[Free Programming Books](https://github.com/EbookFoundation/free-programming-books) are read whole by
the same job, each once a week, with at most one request in a second. A source that cannot be read is
asked again the next day.

Of OpenStax we take facts and links only: the title, authors, year, licence, subjects and links of
each live English book, as its CMS gives them
([`robots.txt`](https://openstax.org/robots.txt) allows that). Its
[terms of use](https://openstax.org/tos) reserve its other text and its covers, so we take no
description and no cover. Each book has its own Creative Commons licence. We name OpenStax and link
the page of the book there.

Free Programming Books is [CC BY 4.0](https://github.com/EbookFoundation/free-programming-books/blob/main/LICENSE):
we credit it, link it and say that we changed the form. Of its two lists of subjects and programming
languages we take the title, authors, licence, headings (to choose our topics) and links. Its links
lead to sites that we do not check one by one, so a book is removed on request.

A book that more than one source lists is shown once, with all of them named. A book of a weekly
source that the source no longer lists leaves with the first read more than 30 days after it was last
seen; while the source cannot be read, no book of it leaves. Of the textbooks at most 4,000 are
remembered, of OpenStax 1,000 and of the programming books 5,000.

To start the memory anew, delete the caches whose keys start with `books-` (on GitHub: Actions, then
Caches). The next run of `books.yml` reads from the first page, and until it has run the site is
published without books.

A book is removed on request by adding an entry to
[`data/library-excluded.json`](../data/library-excluded.json), with the title and one author as
`books.json` writes them:

```json
[{ "title": "The Title of the Book", "author": "Ada Example" }]
```

The next publishing leaves out every listing of that title that names this author or no author, and
whatever is shown as one book with such a listing. A listing that matches stays out also when the
source that listed the book first is lost.

- **A book with more than one source:** leave out `author`, or add an entry for each author that its
  listings name. A listing that names only others is published again once the listings it was shown
  with are lost.
- **A namesake:** a listing without authors is left out by every entry of its title, and it can take
  with it a book of that title by another author, the one it is shown as one with.
- **Without `author`** every book of that title is left out.

Titles are compared without case, punctuation or edition. Authors are compared by the whole name or
by its last word, so an author such as "Sample University" also matches other universities.

The `id` of a book in `books.json`, as a plain string, works too, but only while the listing with that
id is remembered. A file of any other shape is a warning, and `books.json` is then not written.

## A risk that is accepted

When two sources list an event with the same title near the same day, and neither names another place,
it is shown once, with the link of the source that counts first. An entry that someone adds to such a
list under the title of a real event could so replace its link. The lists are reviewed by their
owners, and most online events have no place that could tell them apart.

## Only with permission

| Source | What stands in the way |
| --- | --- |
| [Meetup](https://help.meetup.com/hc/en-us/articles/360027447252-Terms-of-Service) | 5.3 forbids publishing any portion of the platform. 5.4 forbids extracting data for a commercial purpose. The API needs Meetup Pro and [consent for commercial use](https://help.meetup.com/hc/en-us/articles/360028705532-Meetup-API-license-terms) |
| [Luma](https://luma.com/terms) | Forbids republishing content. Its iCal feeds are meant for a person's own calendar |
| [Infosec Conferences](https://infosec-conferences.com/terms) | No automated systems without permission |
| [GDG](https://gdg.community.dev/robots.txt), [Startup Grind](https://www.startupgrind.com/robots.txt) | `robots.txt` forbids `/api/`, where the list is |
| [AI Tinkerers](https://aitinkerers.org/terms) | Asks not to copy or share information without the right to it |
| [Startit](https://startit.rs/uslovi-koriscenja/) | Forbids unauthorised use, and asks for credit and a link |

## Not used

| Source | Why |
| --- | --- |
| [The website ethereum.org](https://ethereum.org/en/terms-of-use/) | The terms forbid robots, although `robots.txt` allows them. Its list of events is read from its repository, see above |
| [GuerrillaBuzz](https://guerrillabuzz.com/terms) | The terms forbid automated reading |

## Not decided

We could not read the terms of online.marketing, cryptonomads.org and Eventbrite.

We found no terms for The Recursive and the Founder Institute. That is not a permission.

None of them will be read until this is settled.
