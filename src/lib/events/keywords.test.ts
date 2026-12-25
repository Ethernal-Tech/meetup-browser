import { expect, test } from "vitest";
import { topicsOfTags } from "../sources/tags";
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
  ["Robotics and physical AI evening", ["ai", "robotics"]],
  ["Humanoid robots with ROS 2", ["robotics"]],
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
  "Test automation with Robot Framework",
  "Write a better robots.txt",
])("says nothing of: %s", (title) => {
  expect(keywordTopics(title, null)).toEqual([]);
});

test("also reads the description", () => {
  expect(keywordTopics("Monthly meetup", "This time about DevOps.")).toEqual(["cloud"]);
});

// Only the AI can tell a digital event of a domain from a medical or a banking one.
test("keywords give no domain", () => {
  expect(keywordTopics("Hospital banking congress", "Fintech, payments, health, energy and climate")).toEqual([]);
  expect(topicsOfTags(["fintech", "finance", "payments", "banking", "health", "healthcare", "energy", "climate"])).toBeNull();
  expect(topicsOfTags(["robotics", "fintech"])).toEqual(["robotics"]);
});
