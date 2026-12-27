// Which books are kept and how their values are read. A source and the cache are both checked with these.
import { createHash } from "node:crypto";
import type { BookLink, BookSource } from "../../src/lib/books/types";
import { topicGroups, topics, type DomainTopicId, type TopicId } from "../../src/lib/events/topics";
import { plainText } from "../../src/lib/sources/gather";
import { cleaned } from "../details";
import { refusedHost } from "../refused";

/** In the order in which they count: a book of several is shown as that of the first. */
export const sources: readonly BookSource[] = ["otl", "openstax", "fpb"];

/** A value of a source as it may be published: plain, visible and short, or `null`. */
export const textOf = (value: unknown) => (typeof value === "string" ? cleaned(plainText(value)) : null);

/** The objects of a list; anything else is left out. */
export const objects = (value: unknown) =>
  (Array.isArray(value) ? value : []).filter(
    (one): one is Record<string, unknown> => typeof one === "object" && one !== null,
  );

const longestAddress = 2000;

/** Whether a link to a book, or to its page, may be shown. */
export function keptLink(address: string): boolean {
  // Without the slashes, browsers look for the page on our own site.
  if (address.length > longestAddress || !/^https?:\/\/(?![/\\])/i.test(address)) return false;
  const url = URL.parse(address);
  if (!url || url.username || url.password || url.href.length > longestAddress) return false;
  const host = url.hostname.replace(/\.+$/, "");
  return host !== "archive.org" && !host.endsWith(".archive.org") && !refusedHost(host);
}

const linkKinds = ["pdf", "ebook", "online"] as const;

/** The first kept link of each kind. */
export function linksOf(found: readonly { kind: unknown; url: unknown }[]): BookLink[] {
  return linkKinds.flatMap((kind) => {
    for (const link of found) {
      if (link.kind === kind && typeof link.url === "string" && keptLink(link.url)) {
        return [{ kind, url: new URL(link.url).href }];
      }
    }
    return [];
  });
}

/** Where the page of a book can be, at each source. */
const pages: Record<BookSource, string | null> = {
  otl: "https://open.umn.edu/",
  openstax: "https://openstax.org/",
  fpb: null,
};

export function pageOf(value: unknown, source: BookSource): string | null {
  const start = pages[source];
  return start && typeof value === "string" && value.startsWith(start) && keptLink(value) ? new URL(value).href : null;
}

const numberOf = (value: unknown) =>
  typeof value === "number" ? value : typeof value === "string" && value.trim() !== "" ? Number(value) : NaN;

export function yearOf(value: unknown, now: Date): number | null {
  const year = numberOf(value);
  return Number.isInteger(year) && year >= 1900 && year <= now.getUTCFullYear() + 1 ? year : null;
}

/** A rating from 0 to 5 means something only with a review. */
export function scoreOf(rating: unknown, reviews: unknown): { rating: number | null; reviews: number } {
  const count = numberOf(reviews);
  const known = Number.isSafeInteger(count) && count > 0 ? count : 0;
  const mark = numberOf(rating);
  return { rating: known > 0 && mark >= 0 && mark <= 5 ? mark : null, reviews: known };
}

const licences = new Map<unknown, string>([
  ["Attribution", "CC BY"],
  ["Attribution-ShareAlike", "CC BY-SA"],
  ["Attribution-NonCommercial", "CC BY-NC"],
  ["Attribution-NonCommercial-ShareAlike", "CC BY-NC-SA"],
  ["Attribution-NoDerivs", "CC BY-ND"],
  ["Attribution-NonCommercial-NoDerivs", "CC BY-NC-ND"],
  ["No Rights Reserved", "CC0"],
  ["Free Documentation License (GNU)", "GNU FDL"],
]);

/** The short name of a licence as the textbook library writes it. */
export const licenceName = (value: unknown): string | null => licences.get(value) ?? null;

/** Any of the words, each a whole one, in either case. */
const words = (...list: string[]) =>
  new RegExp(`(?<![\\p{L}\\p{N}])(?:${list.join("|")})(?![\\p{L}\\p{N}])`, "iu");

type Rules<T extends TopicId = TopicId> = [T, RegExp][];

const subjectRules: Rules = [
  ["software", words("computer science", "programming", "databases", "information systems", "software")],
  ["ai", words("artificial intelligence", "machine learning", "data science")],
  ["marketing", words("marketing")],
  ["startups", words("entrepreneurship")],
  ["leadership", words("management", "leadership")],
  ["blockchain", words("blockchain")],
  ["cloud", words("cloud computing", "containers", "devops")],
  ["robotics", words("robotics")],
];
/** A subject such as "Social Security" counts only for a book that a subject makes one on software. */
const securitySubject = words("security", "cryptography");

const titleRules: Rules = [
  ["ai", words("artificial intelligence", "machine learning", "deep learning", "data science", "neural networks?", "data mining")],
  ["ai-coding", words("AI-assisted", "copilot")],
  ["blockchain", words("blockchain", "bitcoin", "ethereum", "smart contracts?")],
  ["security", words("cybersecurity", "cyber security", "information security", "network security", "computer security", "cryptography")],
  ["cloud", words("cloud computing", "devops", "kubernetes", "docker")],
  ["design", words("user experience", "user interfaces?", "web design", "interaction design", "product design")],
  ["robotics", words("robots?", "robotics")],
  ["software", words("programming", "software", "algorithms?", "databases?", "operating systems?")],
  ["marketing", words("marketing")],
  ["sales", words("sales", "selling", "negotiation")],
  ["startups", words("entrepreneurs?", "entrepreneurship", "startups?")],
  ["leadership", words("leadership", "organizational behavior", "principles of management")],
  ["networking", words("professional networking")],
];

/** In the title or a subject, and only beside a topic of technology. */
const domainRules: Rules<DomainTopicId> = [
  ["fintech", words("fintech", "financial technology")],
  ["health", words("health", "medical", "bioinformatics")],
  ["energy", words("renewable energy", "green energy", "solar", "wind power")],
  ["climate", words("climate", "sustainability", "environmental")],
  ["industry", words("manufacturing", "industrial")],
  ["compliance", words("compliance", "regulation", "privacy law", "data protection")],
  ["supply-chain", words("supply chain", "logistics")],
  ["identity", words("digital identity", "e-government")],
];

/** Each topic among these once, in the order of the filters. */
export const inFilterOrder = (found: readonly unknown[]): TopicId[] =>
  (Object.keys(topics) as TopicId[]).filter((topic) => found.includes(topic));

/** The topics of a book, in the order of the filters. A book without one is left out. */
export function topicsOfBook(subjects: string[], title: string): TopicId[] {
  const found = new Set<TopicId>();
  const match = (rules: Rules, text: string) => {
    for (const [topic, pattern] of rules) if (pattern.test(text)) found.add(topic);
  };
  for (const subject of subjects) match(subjectRules, subject);
  if (found.has("software") && subjects.some((subject) => securitySubject.test(subject))) found.add("security");
  match(titleRules, title);
  if ([...found].some((topic) => Object.hasOwn(topicGroups.technology.topics, topic))) {
    for (const text of [title, ...subjects]) match(domainRules, text);
  }
  return inFilterOrder([...found]);
}

export const bookId = (source: BookSource, key: string): string =>
  `${source}-${createHash("sha256").update(key).digest("hex").slice(0, 12)}`;
