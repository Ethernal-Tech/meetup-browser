# Task 02 deviations

- Events that are over count as other events of an address; titles are compared without the year, with the `+` and `#` that end a word. Why: a remembered page of a past event could describe the next one. Approved by: the session, logged; in the PR.
- Structured data count only when the object also names the event. Why: a page may mark up only another event of that day. Approved by: the session, logged; in the PR.
- A price is "free" or "paid" only, never an amount or a currency; `Detail.price` has `kind` alone, so task 03 shows no amounts. Why: an organizer's own data can hold an outdated amount. Approved by: the engineer, 26 December 2026.
- No "free" once an offer of the object has ended. Why: a page is remembered for 30 days. Approved by: the session, logged; in the PR.
- A `robots` meta tag with `nosnippet`, `none` or `max-snippet:0` gives no description. Why: the organizer asks not to be quoted. Approved by: the session, logged; in the PR.
- More than 50 distinct offers, and numbers from 10,000,000 or with more than two decimals, are unreadable. Why: a hostile page could fill the cache or publish nonsense. Approved by: the session, logged; in the PR.
- dev.events gives no details, and addresses `publicGet` would refuse do not count towards the 600. Why: `docs/sources.md`; no request is sent for them. Approved by: the session, logged; in the PR.
- "Same address" ignores `www.`, a trailing slash, tracking parameters and the fragment, and compares where pages led. Why: one page written two ways is one page. Approved by: the session, logged; in the PR.
