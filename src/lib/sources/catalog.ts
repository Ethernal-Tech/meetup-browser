/** Where the events come from, and what their licences ask us to show. See docs/sources.md. */
export const sources = {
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
} as const satisfies Record<
  string,
  { name: string; url: string; licence: { name: string; url: string } | null }
>;

/** In the order in which their word counts, when two of them say different things of one event. */
export type SourceId = keyof typeof sources;
export const sourceIds = Object.keys(sources) as SourceId[];
