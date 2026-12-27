import { expect, test } from "vitest";
import { bookId, keptLink, licenceName, topicsOfBook } from "./rules";

const software = ["computer science", "programming", "databases", "information systems", "software"];

test("gives the topics of the tables", () => {
  const subjects: [string, string[]][] = [
    ["software", software],
    ["ai", ["artificial intelligence", "machine learning", "data science"]],
    ["marketing", ["marketing"]],
    ["startups", ["entrepreneurship"]],
    ["leadership", ["management", "leadership"]],
    ["blockchain", ["blockchain"]],
    ["cloud", ["cloud computing", "containers", "devops"]],
    ["robotics", ["robotics"]],
  ];
  for (const [topic, words] of subjects) {
    for (const word of words) expect(topicsOfBook([`Applied ${word.toUpperCase()}`], "A book"), word).toEqual([topic]);
  }
  for (const word of ["security", "cryptography"]) {
    expect(topicsOfBook([word, "Databases"], "A book"), word).toEqual(["software", "security"]);
  }

  const titles: [string, string[]][] = [
    ["ai", ["artificial intelligence", "machine learning", "deep learning", "data science", "neural network", "neural networks", "data mining"]],
    ["ai-coding", ["AI-assisted", "copilot"]],
    ["blockchain", ["blockchain", "bitcoin", "ethereum", "smart contract", "smart contracts"]],
    ["security", ["cybersecurity", "cyber security", "information security", "network security", "computer security", "cryptography"]],
    ["cloud", ["cloud computing", "devops", "kubernetes", "docker"]],
    ["design", ["user experience", "user interface", "user interfaces", "web design", "interaction design", "product design"]],
    ["robotics", ["robot", "robots", "robotics"]],
    ["software", ["programming", "software", "algorithm", "algorithms", "database", "databases", "operating system", "operating systems"]],
    ["marketing", ["marketing"]],
    ["sales", ["sales", "selling", "negotiation"]],
    ["startups", ["entrepreneur", "entrepreneurs", "entrepreneurship", "startup", "startups"]],
    ["leadership", ["leadership", "organizational behavior", "principles of management"]],
    ["networking", ["professional networking"]],
  ];
  for (const [topic, words] of titles) {
    for (const word of words) expect(topicsOfBook([], `The ${word}: a book`), word).toEqual([topic]);
  }

  const domain: [string, string[]][] = [
    ["fintech", ["fintech", "financial technology"]],
    ["health", ["health", "medical", "bioinformatics"]],
    ["energy", ["renewable energy", "green energy", "solar", "wind power"]],
    ["climate", ["climate", "sustainability", "environmental"]],
    ["industry", ["manufacturing", "industrial"]],
    ["compliance", ["compliance", "regulation", "privacy law", "data protection"]],
    ["supply-chain", ["supply chain", "logistics"]],
    ["identity", ["digital identity", "e-government"]],
  ];
  for (const [topic, words] of domain) {
    for (const word of words) {
      expect(topicsOfBook([], `Software for ${word}`), word).toEqual(["software", topic]);
      expect(topicsOfBook([word, "Computer Science"], "A book"), word).toEqual(["software", topic]);
      expect(topicsOfBook([], `About ${word}`), word).toEqual([]);
    }
  }
  // Each once, in the order of the filters.
  expect(topicsOfBook(["Marketing", "Computer Science"], "Marketing of health software")).toEqual(["software", "health", "marketing"]);
});

test("does not guess a topic", () => {
  expect(topicsOfBook(["Computer Science"], "Computer Networks")).toEqual(["software"]);
  expect(topicsOfBook(["Education"], "Instructional Design")).toEqual([]);
  expect(topicsOfBook(["Social Security Policy"], "Social Security Policy")).toEqual([]);
  expect(topicsOfBook(["Health Policy"], "Health Policy")).toEqual([]);
  // Only whole words.
  expect(topicsOfBook(["Mismanagements"], "Salesforce, robotize and startupper")).toEqual([]);
});

test("keeps only links that may be shown", () => {
  const long = (length: number) => `https://a.dev/${"x".repeat(length - "https://a.dev/".length)}`;
  for (const address of [
    "https://ARCHIVE.ORG/x",
    "https://archive.org./x",
    "https://web.archive.org/web/1/https://a.dev/",
    "//a.dev/x",
    "https:relative",
    "ftp://a.dev/x",
    "data:text/plain,x",
    "javascript:alert(1)",
    "https://user@a.dev/x",
    "https://user:word@a.dev/x",
    "https://www.meetup.com/x",
    "",
    long(2001),
  ]) {
    expect(keptLink(address), address.slice(0, 60)).toBe(false);
  }
  expect(keptLink(long(2000))).toBe(true);
  expect(keptLink("https://notarchive.org/x")).toBe(true);
  expect(keptLink("http://a.dev/x")).toBe(true);
});

test("names licences and ids", () => {
  const names = [
    ["Attribution", "CC BY"],
    ["Attribution-ShareAlike", "CC BY-SA"],
    ["Attribution-NonCommercial", "CC BY-NC"],
    ["Attribution-NonCommercial-ShareAlike", "CC BY-NC-SA"],
    ["Attribution-NoDerivs", "CC BY-ND"],
    ["Attribution-NonCommercial-NoDerivs", "CC BY-NC-ND"],
    ["No Rights Reserved", "CC0"],
    ["Free Documentation License (GNU)", "GNU FDL"],
  ];
  for (const [words, name] of names) expect(licenceName(words)).toBe(name);
  for (const other of ["All rights reserved", "toString", "", null, 4]) expect(licenceName(other)).toBeNull();
  expect(bookId("otl", "17")).toMatch(/^otl-[0-9a-f]{12}$/);
  expect(bookId("otl", "17")).not.toBe(bookId("otl", "18"));
});
