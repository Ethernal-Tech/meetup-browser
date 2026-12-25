import type { TopicId } from "../events/topics";

const tags: Record<TopicId, string> = {
  software: `software software-development software-engineering software-testing software-quality
    software-architecture programming development developer developers engineering architecture web
    web-development frontend backend mobile java jvm kotlin javascript typescript python php dotnet rust go
    golang ruby clojure cpp groovy haskell scala ocaml css android ios api graphql testing quality
    quality-assurance performance opensource open-source embedded iot spring linux databases database sql
    postgresql low-code accessibility tech-comm`,
  ai: `ai artificial-intelligence machine-learning ml deep-learning llm agents ai-agents agentic agentic-ai
    agent-based-ai generative-ai data data-science data-engineering analytics big-data pytorch
    business-intelligence business-analytics power-bi`,
  "ai-coding": "ai-coding agentic-coding vibe-coding",
  blockchain: "blockchain web3 bitcoin ethereum crypto defi",
  security: "security cybersecurity offensive-security appsec devsecops infosec privacy",
  cloud: `cloud cloud-native cloud-computing devops devsecops kubernetes containers docker sre
    site-reliability site-reliability-engineering platform-engineering infrastructure observability
    monitoring ci-cd aws azure operations`,
  design: "design ux ui product product-management",
  marketing: "marketing digital-marketing seo growth",
  sales: "sales",
  startups: "startup startups entrepreneurship entrepreneurs venture-capital",
  fintech: "fintech finance payments banking",
  leadership: "leadership management career agile project-management",
  // Ours is about people. The sources mean networks of computers with it.
  networking: "",
};
const topicsOf = new Map<string, TopicId[]>();
for (const [topic, words] of Object.entries(tags) as [TopicId, string][]) {
  for (const word of words.split(/\s+/).filter(Boolean)) {
    topicsOf.set(word, [...(topicsOf.get(word) ?? []), topic]);
  }
}

/** The topics that a source names with its own words, or `null` when it names none that we have. */
export function topicsOfTags(found: readonly string[]): TopicId[] | null {
  const topics = new Set(found.flatMap((tag) => topicsOf.get(tag.toLowerCase()) ?? []));
  return topics.size > 0 ? [...topics] : null;
}
