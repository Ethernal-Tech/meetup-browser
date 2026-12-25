# Task 06 deviations

- A feed or a page of an agency may have at most 1,000,000 bytes: `Get` takes a limit for one answer
  now. Why: all pages are kept at once, and large ones could end the whole refresh for lack of memory.
  Approved by: not asked; from the security and code review.
- Pages are asked for during five minutes, one at a time for each site. Why: a page that comes slowly
  could outlast the time limit of the job. Approved by: not asked; from the security review.
- A feed that names no event counts as one that could not be read. Why: a page that says the site is
  away would drop the events of that agency. Approved by: not asked; from the code review.
- `README.md` changed too. Why: it names the sources whose events wait for the AI. Approved by: not
  asked.
