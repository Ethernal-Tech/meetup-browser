# Task 01 deviations

- A host with more than 2000 rules, or 100,000 characters of them, for us in `robots.txt` is not read. Why: the first 1 MB of rules could block the job or fill its memory. Approved by: the session, logged; in the PR.
- A call has 60 s for its own requests and pauses; waiting for other calls does not count. Why: many pages of one fast host would else be marked as failed. Approved by: the session, logged; in the PR.
- `168.63.129.16` and addresses over 2000 characters are refused too. Why: the host address of the cloud looks public; long addresses make matching dear. Approved by: the session, logged; in the PR.
- `publicGet` has the option `deadline`, and `scripts/robots.ts` also exports `robotsRules` and `allowedByRules`. Why: rules are parsed once per host. Approved by: the session, logged; in the PR.
