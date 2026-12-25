import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import type { MergedEvent } from "../src/lib/events/types";
import { readTopics, toSort, withTopics, writeTopics } from "./topics";

let folder: string;
beforeEach(async () => {
  folder = await mkdtemp(path.join(os.tmpdir(), "topics-"));
});
afterEach(() => rm(folder, { recursive: true, force: true }));

const event = (id: string, title: string, topics: MergedEvent["topics"] = null) =>
  ({ id, title, description: null, topics, sourceId: "owasp", alsoIn: [] as string[] }) as MergedEvent;

test("what the AI said counts, else the source's hints and the words of the event", () => {
  const events = [
    event("a", "DevOps day", ["security"]),
    event("b", "DevOps day", ["security"]),
    event("c", "A walk"),
    event("d", "A walk"),
  ];
  expect(withTopics(events, { a: ["ai"], c: [] }).map(({ topics }) => topics)).toEqual([
    ["ai"],
    ["security", "cloud"],
    [],
    null,
  ]);
});

test("those to come are sorted first, then the past ones, the latest first", () => {
  const upcoming = [event("a", ""), event("b", "")];
  const past = [event("old", ""), event("new", "")];
  expect(toSort(upcoming, past, { a: [] }).map(({ id }) => id)).toEqual(["b", "new", "old"]);
});

test("is written one event a line, only for events that are still kept", async () => {
  const file = path.join(folder, "topics.json");
  expect(await readTopics(file)).toEqual({});
  await writeTopics(file, { b: ["ai"], a: [], gone: ["ai"] }, new Set(["a", "b", "new"]));
  expect(await readFile(file, "utf8")).toBe('{\n  "a": [],\n  "b": ["ai"]\n}\n');
  expect(await readTopics(file)).toEqual({ a: [], b: ["ai"] });
});

test.each(["{", "[]", '{"a":"ai"}', '{"a":["nonsense"]}'])("a broken file stops the run: %s", async (text) => {
  const file = path.join(folder, "topics.json");
  await writeFile(file, text);
  await expect(readTopics(file)).rejects.toThrow();
});

test("an event that the AI has not answered for gets no domain, wherever its topic came from", () => {
  const events = [
    event("a", "A walk", ["health", "fintech"]),
    event("b", "DevOps day", ["energy", "security"]),
    event("c", "Hospital banking congress", ["health"]),
  ];
  expect(withTopics(events, { c: ["health", "software"] }).map(({ topics }) => topics)).toEqual([
    null,
    ["security", "cloud"],
    ["health", "software"],
  ]);
});

test("takes four topics of an event", async () => {
  const file = path.join(folder, "topics.json");
  await writeFile(file, '{"a":["ai","health","energy","supply-chain"]}');
  expect(await readTopics(file)).toEqual({ a: ["ai", "health", "energy", "supply-chain"] });
});

test("new sources wait for their topics", () => {
  const from = (id: string, sourceId: string, ...alsoIn: string[]) =>
    ({ ...event(id, "DevOps day"), sourceId, alsoIn }) as MergedEvent;
  const events = [
    from("shared", "confs-tech", "databio"),
    from("other-way", "databio", "confs-tech"),
    from("alone", "databio"),
    from("two-new", "ccfddl", "robotics"),
    from("ethereum", "ethereum"),
    from("answered", "robotics"),
  ];
  expect(withTopics(events, { answered: ["robotics"] }).map(({ topics }) => topics)).toEqual([
    ["cloud"],
    ["cloud"],
    [],
    [],
    [],
    ["robotics"],
  ]);
});

test("an EU event waits for its topics", () => {
  const eu = (id: string) => ({ ...event(id, "DevOps day"), sourceId: "eu-agencies" }) as MergedEvent;
  expect(withTopics([eu("a"), eu("b")], { b: ["energy"] }).map(({ topics }) => topics)).toEqual([
    [],
    ["energy"],
  ]);
});

test("the AI may hide an entry of our list", () => {
  const own = (id: string) => ({ ...event(id, "DevOps day"), sourceId: "local" }) as MergedEvent;
  expect(withTopics([own("a"), own("b")], { b: [] }).map(({ topics }) => topics)).toEqual([["cloud"], []]);
});
