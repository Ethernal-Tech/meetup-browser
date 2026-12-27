import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { politeGet } from "./get";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const answers = (answer: () => Response) => {
  const calls: { url: string; at: number }[] = [];
  vi.stubGlobal("fetch", async (url: string) => {
    calls.push({ url, at: Date.now() });
    return answer();
  });
  return calls;
};

test("one site is asked once a second, and another one does not wait for it", async () => {
  const calls = answers(() => new Response("ok"));
  const start = Date.now();
  const get = politeGet();
  const all = Promise.all(["https://a.dev/1", "https://a.dev/2", "https://a.dev/3", "https://b.dev/1"].map((url) => get(url)));
  await vi.runAllTimersAsync();
  await all;
  const after = Object.fromEntries(calls.map(({ url, at }) => [url, at - start]));
  expect(after["https://b.dev/1"]).toBe(0);
  expect(after["https://a.dev/1"]).toBe(0);
  expect(after["https://a.dev/2"]).toBeGreaterThanOrEqual(1000);
  expect(after["https://a.dev/3"]).toBeGreaterThanOrEqual(2000);
});

test("a refused page is an error, and the next one is still read", async () => {
  let first = true;
  answers(() => {
    const status = first ? 404 : 200;
    first = false;
    return new Response("text", { status });
  });
  const get = politeGet();
  const [refused, read] = [get("https://a.dev/1"), get("https://a.dev/2")];
  const settled = Promise.allSettled([refused, read]);
  await vi.runAllTimersAsync();
  await settled;
  await expect(refused).rejects.toThrow("HTTP 404 of a.dev");
  expect((await read).toString()).toBe("text");
});

test("a redirect to another site is not followed", async () => {
  const asked = vi.fn(async () => new Response("ok"));
  vi.stubGlobal("fetch", asked);
  await politeGet()("https://a.dev/1");
  expect(asked).toHaveBeenCalledWith("https://a.dev/1", expect.objectContaining({ redirect: "error" }));
});

test("an endless answer is an error", async () => {
  const endless = () =>
    new ReadableStream({ pull: (controller) => controller.enqueue(new Uint8Array(100)) });
  answers(() => new Response(endless()));
  await expect(politeGet({ largest: 1000 })("https://a.dev/1")).rejects.toThrow("too large");
});

test("one answer may be given a lower limit", async () => {
  answers(() => new Response("x".repeat(100)));
  const get = politeGet();
  const [small, large] = [get("https://a.dev/1", { largest: 10 }), get("https://b.dev/1")];
  const settled = Promise.allSettled([small, large]);
  await vi.runAllTimersAsync();
  await settled;
  await expect(small).rejects.toThrow("too large");
  expect((await large).length).toBe(100);
});

test("waits after every request", async () => {
  let first = true;
  const calls = answers(() => {
    const status = first ? 503 : 200;
    first = false;
    return new Response("text", { status });
  });
  const start = Date.now();
  const get = politeGet({ pause: 120_000 });
  const settled = Promise.allSettled([1, 2, 3].map((n) => get(`https://a.dev/${n}`)));
  await vi.runAllTimersAsync();
  await settled;
  expect(calls.map(({ at }) => at - start)).toEqual([0, 120_000, 240_000]);
  // Nothing is left that would keep the process running.
  expect(vi.getTimerCount()).toBe(0);
});
