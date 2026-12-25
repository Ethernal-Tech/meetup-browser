/** What the events are about, in the order in which the filters show it. */
export const topics = {
  software: "Software engineering",
  ai: "AI & data",
  "ai-coding": "AI-assisted coding",
  blockchain: "Blockchain & Web3",
  security: "Cybersecurity",
  cloud: "Cloud & DevOps",
  design: "Product & design",
  marketing: "Digital marketing",
  sales: "Sales",
  startups: "Entrepreneurship & startups",
  fintech: "Fintech",
  leadership: "Leadership & career",
  networking: "Networking",
} as const;

export type TopicId = keyof typeof topics;
