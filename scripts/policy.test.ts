import { expect, test } from "vitest";
import { hashesOf } from "./policy-hashes.mjs";

const page = (...scripts: string[]) => `<head>${scripts.join("")}</head>`;

test("each script of the build that stands in a page gets its hash, and no other does", () => {
  const html = page(
    '<script src="/a.js"></script>',
    '<script>(self.__next_f=self.__next_f||[]).push([0])</script>',
    '<script>self.__next_f.push([1,"x"])</script>',
    '<script id="_R_">(globalThis["TURBOPACK"] || (globalThis["TURBOPACK"] = [])).push({})</script>',
  );
  const hashes = hashesOf(html, "index.html");
  expect(hashes).toHaveLength(3);
  for (const hash of hashes) expect(hash).toMatch(/^'sha256-[A-Za-z0-9+/]{43}='$/);
});

test.each([
  "<script>alert(1)</script>",
  "<script>self.__next_f;alert(1)</script>",
  '<script type="module">fetch("//evil.example")</script>',
])("a page with another script is refused: %s", (script) => {
  expect(() => hashesOf(page(script), "index.html")).toThrow("index.html has a script that is not of the build");
});
