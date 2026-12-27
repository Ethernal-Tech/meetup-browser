import { readFile } from "node:fs/promises";
import path from "node:path";
import { expect, test } from "vitest";
import { parse } from "yaml";

interface Step {
  uses?: string;
  run?: string;
  if?: string;
  env?: unknown;
  with?: Record<string, unknown>;
}

const read = async (name: string) =>
  parse(await readFile(path.join(import.meta.dirname, "../../.github/workflows", name), "utf8"));

const cache = (steps: Step[], part: "restore" | "save") =>
  steps.filter(({ uses, with: given }) => uses?.startsWith(`actions/cache/${part}@`) && given?.path === ".books");

test("the book jobs share one cache", async () => {
  const site = await read("site.yml");
  const books = await read("books.yml");
  const data = site.jobs.data.steps as Step[];
  const siteSteps = Object.values(site.jobs as Record<string, { steps: Step[] }>).flatMap(({ steps }) => steps);
  const jobs = Object.values(books.jobs as Record<string, Record<string, unknown> & { steps: Step[] }>);
  expect(jobs).toHaveLength(1);
  const [job] = jobs;
  const steps = job!.steps;

  const [restored] = cache(data, "restore");
  const [first] = cache(steps, "restore");
  const [saved] = cache(steps, "save");
  expect(cache(siteSteps, "save")).toEqual([]);
  for (const step of [restored, first]) {
    expect(step!.with).toEqual({
      path: ".books",
      key: "books-${{ github.run_id }}-${{ github.run_attempt }}",
      "restore-keys": "books-",
    });
  }
  expect(saved!.with).toEqual({ path: ".books", key: "books-${{ github.run_id }}-${{ github.run_attempt }}" });
  expect(saved!.if).toBe("${{ !cancelled() }}");

  expect(books.permissions).toEqual({ contents: "read" });
  expect(job!.permissions).toBeUndefined();
  expect(site.permissions).toEqual({ contents: "read" });
  expect(site.jobs.data.permissions).toBeUndefined();
  const pinned = new Set(siteSteps.map(({ uses }) => uses).filter(Boolean));
  for (const { uses } of steps) {
    if (!uses) continue;
    expect(uses).toMatch(/@[0-9a-f]{40}$/);
    expect(pinned).toContain(uses);
  }

  expect(books.on).toEqual({ schedule: [{ cron: "47 0 * * *" }], workflow_dispatch: null });
  expect(job!.if).toBe("github.ref == 'refs/heads/main'");
  expect(books.concurrency).toEqual({ group: "books", "cancel-in-progress": false });
  expect(job!["timeout-minutes"]).toBe(90);
  const uses = (name: string) => steps.find((step) => step.uses?.startsWith(`${name}@`))!.with;
  expect(uses("actions/checkout")).toEqual({ "persist-credentials": false });
  expect(uses("actions/setup-node")).toEqual({ "node-version-file": ".nvmrc", "package-manager-cache": false });
  expect(steps.map((step) => step.run).filter(Boolean)).toEqual(["npm ci --ignore-scripts", "npm run books"]);
});
