/** What the events are about, in groups that narrow each other, in the order in which the filters show them. */
export const topicGroups = {
  technology: {
    name: "Technology",
    topics: {
      software: "Software engineering",
      ai: "AI & data",
      "ai-coding": "AI-assisted coding",
      blockchain: "Blockchain & Web3",
      security: "Cybersecurity",
      cloud: "Cloud & DevOps",
      design: "Product & design",
      robotics: "Robotics & physical AI",
    },
  },
  // Only the AI gives these, and only to events about digital work in the domain.
  domain: {
    name: "Domain",
    topics: {
      fintech: "Fintech",
      health: "Health",
      energy: "Green energy",
      climate: "Climate & environment",
      industry: "Industry",
      compliance: "Regulation & compliance",
      "supply-chain": "Supply chain & traceability",
      identity: "Digital identity & e-government",
    },
  },
  business: {
    name: "Business",
    topics: {
      marketing: "Digital marketing",
      sales: "Sales",
      startups: "Entrepreneurship & startups",
      leadership: "Leadership & career",
      networking: "Networking",
    },
  },
} as const;

export type TopicGroup = keyof typeof topicGroups;
type Groups = typeof topicGroups;
export type TopicId = { [G in TopicGroup]: keyof Groups[G]["topics"] }[TopicGroup];
export type DomainTopicId = keyof Groups["domain"]["topics"];

export const topics = {
  ...topicGroups.technology.topics,
  ...topicGroups.domain.topics,
  ...topicGroups.business.topics,
} as const;

const groups = new Map<string, TopicGroup>(
  (Object.keys(topicGroups) as TopicGroup[]).flatMap((group) =>
    Object.keys(topicGroups[group].topics).map((id) => [id, group] as const),
  ),
);

/** The group of a topic, or `null` for anything else, such as a word from an address. */
export const groupOf = (id: string): TopicGroup | null => groups.get(id) ?? null;
