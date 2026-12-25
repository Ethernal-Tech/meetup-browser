# Task 03 deviations

- `e2e/pages.spec.ts` finds the logo by its role. Why: both logos are now in the page and the style shows one, so that the logo follows a chosen theme. Approved by: implementer (test upkeep).
- Below 640 px the word "Theme" is for screen readers only, and the logo and the name of the site are smaller. Why: with them the select fell to a second row on a phone of 360 px. Approved by: implementer (look, seen on screenshots).
- `mapsUrl` also gives no address for an online event that names a city. Why: there is no place to go to. Approved by: implementer (no event of the sources is like that today).
