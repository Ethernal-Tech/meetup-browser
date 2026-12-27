// The only job that may write to the repository takes a file from a job that runs code of others.
// These tests run its step as GitHub does.
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { parse } from "yaml";
import { topics } from "../src/lib/events/topics";

let folder: string;
beforeEach(async () => {
  folder = await mkdtemp(path.join(os.tmpdir(), "workflow-"));
  await mkdir(path.join(folder, "topics"));
  await mkdir(path.join(folder, "scripts"));
});
afterEach(() => rm(folder, { recursive: true, force: true }));

const read = async () =>
  parse(await readFile(path.join(import.meta.dirname, "../.github/workflows/site.yml"), "utf8"));

// The key that sorts the topics is ours and secret. What is built into the site is public.
test("only the refresh has the Gemini key", async () => {
  const { jobs, ...rest } = await read();
  const { data, ...others } = jobs;
  expect(JSON.stringify(data)).toContain("secrets.GEMINI_API_KEY");
  expect(JSON.stringify([rest, others])).not.toContain("GEMINI_API_KEY");
});

/** What is committed, or `null` when the file is refused. */
async function taken(json: string): Promise<string | null> {
  const workflow = await read();
  const step = (workflow.jobs.remember.steps as { run?: string }[]).find(({ run }) => run?.includes("jq "))!;
  await writeFile(path.join(folder, "topics/topics.json"), json);
  try {
    execFileSync("bash", ["-e", "-c", step.run!], {
      cwd: folder,
      env: { ...process.env, RUNNER_TEMP: folder },
      stdio: "pipe",
    });
  } catch {
    expect(existsSync(path.join(folder, "scripts/topics.json"))).toBe(false);
    return null;
  }
  return readFile(path.join(folder, "scripts/topics.json"), "utf8");
}

// The step uses the tools of the machine of GitHub.
describe.skipIf(process.platform !== "linux")("the topics that the refresh commits", () => {
  test("are written as the refresh writes them, one event a line", async () => {
    expect(await taken('{"b":["ai","health","energy","supply-chain"],\n"a":[]}')).toBe(
      '{\n  "a": [],\n  "b": ["ai","health","energy","supply-chain"]\n}\n',
    );
    expect(await taken("{}")).toBe("{\n\n}\n");
  });

  test("may be every topic that the site knows", async () => {
    const all = Object.fromEntries(Object.keys(topics).map((id) => [id, [id]]));
    expect(await taken(JSON.stringify(all))).toContain('"supply-chain": ["supply-chain"]');
  });

  test("carry nothing that was not checked, such as the first of two equal keys", async () => {
    expect(await taken('{"a":["any text"],"a":["ai"]}')).toBe('{\n  "a": ["ai"]\n}\n');
  });

  test.each([
    ["five topics of an event", '{"a":["ai","health","energy","supply-chain","sales"]}'],
    ["a topic that the next refresh would refuse", '{"a":["nonsense"]}'],
    ["a key that is no id", '{"a b":["ai"]}'],
    ["a topic that is no text", '{"a":[1]}'],
    ["a second value", '{}{"a":["ai"]}'],
  ])("are refused with %s", async (_, json) => {
    expect(await taken(json)).toBeNull();
  });
});
