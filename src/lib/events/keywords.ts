// What an event is about, by the words of its title and excerpt. For when the AI has not said.
import type { TopicId } from "./topics";

/** Whole words only, also for words that end in a sign, such as C++. */
const words = (list: string) => new RegExp(`(?<![\\p{L}\\p{N}])(?:${list})(?![\\p{L}\\p{N}])`, "iu");

const keywords: Record<TopicId, RegExp> = {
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
  marketing: words("marketing|seo|growth hacking"),
  sales: words("sales"),
  startups: words("start-?ups?|founders?|entrepreneurs?|entrepreneurship|venture capital"),
  fintech: words("fintech|payments?|open banking|banking"),
  leadership: words(
    "leadership|engineering managers?|project management|agile|scrum|career|hiring|job search|land a job|interviews?",
  ),
  // Not networks of computers.
  networking: words("(?:founders?|business|professional)? ?networking (?:drinks|event|night|evening|breakfast|mixer)|mixer|meet and greet|happy hour"),
};

/** Only in capitals: "ai" is a word of French and Italian. */
const shortForAi = /(?<![\p{L}\p{N}])AI(?![\p{L}\p{N}])/u;

export function keywordTopics(title: string, description: string | null): TopicId[] {
  const text = `${title}\n${description ?? ""}`;
  return (Object.keys(keywords) as TopicId[]).filter(
    (topic) => keywords[topic].test(text) || (topic === "ai" && shortForAi.test(text)),
  );
}
