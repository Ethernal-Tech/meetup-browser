# Task 05 deviations

- `readCcfddl(yaml, fromYear)` takes the first year, which the interface left out. Why: the reader stays testable without a clock. Approved by: Claude.
- US states written in full (not Georgia, a country) count as the US, and ccfddl places get the same rule as databio. Why: the real lists write both. Approved by: Claude.
- Robotics events get the topic `robotics` as a hint, and "& Virtual" or "and hybrid" count as hybrid. Why: what the list is about, and what the file writes. Approved by: Claude.
- New small files `yaml.ts` and `open-data.ts`. Why: shared by the readers. Approved by: Claude.
