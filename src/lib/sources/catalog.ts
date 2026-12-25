/** Where the events come from, and what their licences ask us to show. See docs/sources.md. */
export const sources = {
  // First, so that our own word counts before that of others.
  local: {
    name: "Our own list",
    url: "https://github.com/Ethernal-Tech/meetup-browser/blob/main/data/local-events.json",
    licence: null,
  },
  "linux-foundation": {
    name: "Linux Foundation Events",
    url: "https://events.linuxfoundation.org/",
    licence: { name: "CC BY 3.0", url: "https://creativecommons.org/licenses/by/3.0/" },
  },
  owasp: {
    name: "OWASP",
    url: "https://owasp.org/events/",
    licence: { name: "CC BY-SA 4.0", url: "https://creativecommons.org/licenses/by-sa/4.0/" },
  },
  "confs-tech": {
    name: "confs.tech",
    url: "https://confs.tech/",
    licence: {
      name: "MIT",
      url: "https://github.com/tech-conferences/conference-data/blob/main/LICENSE",
    },
  },
  "developers-events": {
    name: "developers.events",
    url: "https://developers.events/",
    licence: { name: "CC BY-NC 4.0", url: "https://creativecommons.org/licenses/by-nc/4.0/" },
  },
  "dev-events": { name: "dev.events", url: "https://dev.events/", licence: null },
  ccfddl: {
    name: "ccfddl",
    url: "https://ccfddl.com/",
    licence: { name: "MIT", url: "https://github.com/ccfddl/ccf-deadlines/blob/main/LICENSE" },
  },
  databio: {
    name: "conferences.databio.org",
    url: "https://conferences.databio.org/",
    licence: { name: "CC BY 4.0", url: "https://creativecommons.org/licenses/by/4.0/" },
  },
  robotics: {
    name: "Awesome Robotics Conferences",
    url: "https://github.com/torydebra/AwesomeRoboticsConferencesAndSchoolsList",
    licence: {
      name: "GPL-3.0",
      url: "https://github.com/torydebra/AwesomeRoboticsConferencesAndSchoolsList/blob/master/LICENSE.md",
    },
  },
  ethereum: {
    name: "ethereum.org",
    url: "https://github.com/ethereum/ethereum-org-website",
    licence: { name: "MIT", url: "https://github.com/ethereum/ethereum-org-website/blob/dev/LICENSE" },
  },
  "eu-agencies": {
    name: "European Commission agencies",
    url: "https://commission.europa.eu/",
    licence: { name: "CC BY 4.0", url: "https://creativecommons.org/licenses/by/4.0/" },
  },
} as const satisfies Record<
  string,
  { name: string; url: string; licence: { name: string; url: string } | null }
>;

/** In the order in which their word counts, when two of them say different things of one event. */
export type SourceId = keyof typeof sources;
export const sourceIds = Object.keys(sources) as SourceId[];

/**
 * Their lists hold much that is not about our topics, so an event that only they list is shown only
 * once the AI has given it a topic.
 */
export const heldUntilSorted: ReadonlySet<SourceId> = new Set([
  "ccfddl",
  "databio",
  "robotics",
  "ethereum",
  "eu-agencies",
]);
