// What an event is about, by the words of its title and excerpt. For when the AI has not said.
import type { DomainTopicId, TopicId } from "./topics";

/** Whole words only, also for words that end in a sign, such as C++. */
const words = (list: string) => new RegExp(`(?<![\\p{L}\\p{N}])(?:${list})(?![\\p{L}\\p{N}])`, "iu");

// No words for the topics of the domain group: they need the AI, which can tell an event about digital
// work from a medical or a banking one.
const keywords: Record<Exclude<TopicId, DomainTopicId>, RegExp> = {
  software: words(
    "software|developers?|programming|coding|javascript|typescript|python|java|kotlin|rust|golang|php|ruby|\\.net|c\\+\\+|c#|front-?end|back-?end|web development|open source|devfest|dev ?day",
  ),
  ai: words(
    "artificial intelligence|machine learning|deep learning|llms?|gen ?ai|generative ai|agentic|chatgpt|claude|data science|data engineering|analytics|mlops",
  ),
  "ai-coding": words(
    "vibe[- ]?coding|ai[- ]assisted (?:coding|programming|development)|agentic (?:coding|engineering)|ai coding|claude code|github copilot",
  ),
  blockchain: words("blockchain|web3|bitcoin|ethereum|crypto(?:currency|currencies)?|defi|solidity|smart contracts?"),
  security: words("security|cyber ?security|infosec|appsec|devsecops|owasp|pentest(?:ing)?|ethical hacking"),
  cloud: words("cloud|devops|devsecops|kubernetes|docker|platform engineering|sre|aws|azure|terraform|serverless|observability"),
  design: words("ux|ui/ux|user experience|product design|product management|product managers?|figma|design systems?"),
  // Not the testing tool, nor the file for crawlers.
  robotics: words("robotics|robots?(?! framework|\\.txt)|physical ai|embodied ai|humanoids?|ros ?2"),
  marketing: words("marketing|seo|growth hacking"),
  sales: words("sales"),
  startups: words("start-?ups?|founders?|entrepreneurs?|entrepreneurship|venture capital"),
  leadership: words(
    "leadership|engineering managers?|project management|agile|scrum|career|hiring|job search|land a job|interviews?",
  ),
  // Not networks of computers.
  networking: words("(?:founders?|business|professional)? ?networking (?:drinks|event|night|evening|breakfast|mixer)|mixer|meet and greet|happy hour"),
};

/** Only in capitals: "ai" is a word of French and Italian. */
const shortForAi = /(?<![\p{L}\p{N}])AI(?![\p{L}\p{N}])/u;

// These give no topic. An event that has one only is not believed to be about nothing when most of a
// batch gets no topic, and is asked about again. A broad word can so cost that question at every
// refresh, within the day's limit, which is the price of the guard.
const domains = words(
  "fintech|payments?|banking|finance|health|healthcare|medtech|medical|energy|renewables?|solar|climate|environment(?:al)?|sustainability|industry|industrial|manufacturing|compliance|regulation|regulatory|gdpr|ai act|supply[- ]chain|logistics|traceability|digital identity|e-?government|eidas|govtech",
);

export const namesADomain = (title: string, description: string | null): boolean =>
  domains.test(`${title}\n${description ?? ""}`);

export function keywordTopics(title: string, description: string | null): TopicId[] {
  const text = `${title}\n${description ?? ""}`;
  return (Object.keys(keywords) as (keyof typeof keywords)[]).filter(
    (topic) => keywords[topic].test(text) || (topic === "ai" && shortForAi.test(text)),
  );
}
