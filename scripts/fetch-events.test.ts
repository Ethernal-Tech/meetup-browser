// The script runs here with its sources and its files replaced, so nothing is read or written.
import path from "node:path";
import { afterAll, expect, test, vi } from "vitest";
import { writeBooks } from "./books/store";

vi.mock("./books/store", () => ({ writeBooks: vi.fn(async () => ["a problem of the books"]) }));
vi.mock("./read-sources", () => ({ readSources: async () => ({ "dev-events": new Error("not read") }) }));
vi.mock("./combine", () => ({ combine: () => ({ kept: {}, upcoming: [], past: [], notes: [] }) }));
vi.mock("./details", () => ({
  detailsOrNone: async () => ({ details: {}, problems: [] }),
  withDetails: (events: unknown[]) => events,
}));
vi.mock("./write-events", () => ({
  readKept: async () => ({ kept: {}, problem: null }),
  writeEvents: vi.fn(),
  writeKept: vi.fn(),
  writeLinks: vi.fn(),
}));

afterAll(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test("publishes the books with the events", async () => {
  vi.stubEnv("GEMINI_API_KEY", "");
  vi.stubEnv("GITHUB_ACTIONS", "true");
  vi.stubGlobal("fetch", async () => Promise.reject(new Error("no network in a test")));
  const printed = vi.spyOn(console, "log").mockImplementation(() => {});
  const exit = vi.spyOn(process, "exit").mockImplementation(() => undefined as never);
  await import("./fetch-events");

  const root = path.join(import.meta.dirname, "..");
  expect(vi.mocked(writeBooks).mock.calls).toEqual([
    [
      path.join(root, ".books"),
      path.join(root, "data/library-excluded.json"),
      path.join(root, "public/data/books.json"),
      expect.any(Date),
    ],
  ]);
  expect(printed).toHaveBeenCalledWith("::warning::a problem of the books");
  expect(exit).toHaveBeenCalled();
});
