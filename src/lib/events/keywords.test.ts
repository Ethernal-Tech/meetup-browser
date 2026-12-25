import { expect, test } from "vitest";
import { keywordTopics } from "./keywords";

test.each([
  ["Monthly AI and LLM evening", ["ai"]],
  ["Vibe coding with Claude Code", ["software", "ai", "ai-coding"]],
  ["Ethereum builders: smart contracts", ["blockchain"]],
  ["OWASP chapter: AppSec for Kubernetes", ["security", "cloud"]],
  ["Rust Hack and Learn", ["software"]],
  ["C++ and .NET developers", ["software"]],
  ["UX research and product management", ["design"]],
  ["SEO and digital marketing for B2B sales", ["marketing", "sales"]],
  ["Startup founders pitch night", ["startups"]],
  ["Fintech and open banking", ["fintech"]],
  ["How to land a job: career strategy", ["leadership"]],
  ["Founders networking drinks", ["startups", "networking"]],
])("%s", (title, topics) => {
  expect(keywordTopics(title, null)).toEqual(topics);
});

test.each([
  "Maintain your garden",
  "An introduction to cryptography",
  "Computer networking basics",
  "English and Spanish conversation",
  "Trust your crust",
  "Comment j'ai appris à cuisiner",
  "Benvenuti ai lavori",
])("says nothing of: %s", (title) => {
  expect(keywordTopics(title, null)).toEqual([]);
});

test("also reads the description", () => {
  expect(keywordTopics("Monthly meetup", "This time about DevOps.")).toEqual(["cloud"]);
});
