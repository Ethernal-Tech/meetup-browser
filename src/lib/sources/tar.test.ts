import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test } from "vitest";
import { filesOfTar } from "./tar";

test("reads the wanted files of a packed folder", () => {
  const folder = mkdtempSync(path.join(tmpdir(), "tar-"));
  try {
    const long = `conferences/2027/${"long-".repeat(25)}name.json`;
    mkdirSync(path.join(folder, "data-main/conferences/2027"), { recursive: true });
    writeFileSync(path.join(folder, "data-main/conferences/2027/php.json"), '["é"]');
    writeFileSync(path.join(folder, "data-main", long), "x".repeat(1500));
    writeFileSync(path.join(folder, "data-main/README.md"), "no");
    symlinkSync("/etc/hostname", path.join(folder, "data-main/conferences/2027/link.json"));
    const packed = execFileSync("tar", ["-cz", "--format=pax", "-C", folder, "data-main"]);
    const files = filesOfTar(packed, (name) => name.endsWith(".json"));
    expect(Object.fromEntries(files)).toEqual({
      "conferences/2027/php.json": '["é"]',
      [long]: "x".repeat(1500),
    });
  } finally {
    rmSync(folder, { recursive: true });
  }
});

test("something else than a packed folder is an error", () => {
  expect(() => filesOfTar(Buffer.from("<html>"), () => true)).toThrow();
});
