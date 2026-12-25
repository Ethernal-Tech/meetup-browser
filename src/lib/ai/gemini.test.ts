import { expect, test } from "vitest";
import { askGemini } from "./gemini";

const key = "secret-key";
const ask = (respond: (url: string, init: RequestInit) => Response | Promise<Response>) =>
  askGemini({ key, prompt: "Sort.", schema: { type: "object" } }, async (url, init) =>
    respond(String(url), init!),
  );

const answer = (text: string, status = "completed") =>
  Response.json({ status, steps: [{ type: "model_output", content: [{ type: "text", text }] }] });

test("the key goes only into its header, and no redirect is followed", async () => {
  let sent: [string, RequestInit] | undefined;
  const result = await ask((url, init) => {
    sent = [url, init];
    return answer('{"a":1}');
  });
  expect(result).toEqual({ ok: true, data: { a: 1 } });
  const [url, init] = sent!;
  expect(url).toBe("https://generativelanguage.googleapis.com/v1/interactions");
  expect((init.headers as Record<string, string>)["x-goog-api-key"]).toBe(key);
  expect(url + String(init.body)).not.toContain(key);
  expect(init.redirect).toBe("error");
  expect(JSON.parse(String(init.body))).toMatchObject({ store: false });
});

test.each([
  [401, "", "key"],
  [400, "API key not valid", "key"],
  [429, '{"error":{"code":"quota_exceeded"}}', "used-up"],
  [429, "requests per day", "used-up"],
  [429, "too fast", "limit"],
  [503, "", "busy"],
  [500, "", "failed"],
])("HTTP %i %s means %s", async (status, body, reason) => {
  const result = await ask(() => new Response(body, { status }));
  expect(result).toMatchObject({ ok: false, reason });
});

test.each([
  ["a cut off answer", () => answer('{"a":1}', "incomplete")],
  ["text that is not JSON", () => answer("Sure! secret-key")],
  ["another form", () => Response.json({ hello: "secret-key" })],
  ["no answer", () => Promise.reject(new Error("secret-key"))],
])("fails on %s, and repeats nothing of it", async (_, respond) => {
  const result = await ask(respond);
  expect(result).toMatchObject({ ok: false, reason: "failed" });
  expect(JSON.stringify(result)).not.toContain("secret-key");
});

test("a word of Google's error is repeated only when it is plain", async () => {
  const result = await ask(
    () => new Response('{"error":{"code":"::error::secret-key"}}', { status: 400 }),
  );
  expect(result).toEqual({ ok: false, reason: "failed", detail: "HTTP 400, unknown" });
});
