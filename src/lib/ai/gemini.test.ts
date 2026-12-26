import { expect, test } from "vitest";
import { askGemini, type Question } from "./gemini";
import { everydayModel } from "./models";

const key = "secret-key";
const ask = (respond: (url: string, init: RequestInit) => Response | Promise<Response>) =>
  askGemini({ key, input: "Sort.", schema: { type: "object" } }, async (url, init) =>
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

/** Google that does not answer before the request is given up. */
const silent = (_: string, init: RequestInit) =>
  new Promise<Response>((_, reject) => {
    const give = () => reject(new Error("aborted"));
    if (init.signal!.aborted) give();
    init.signal!.addEventListener("abort", give);
  });

const asked = (rest: Partial<Question>, send: (address: string, init: RequestInit) => Promise<Response>) =>
  askGemini({ key, input: "Sort.", schema: { type: "object" }, ...rest }, send);

test("a prompt alone goes out as before", async () => {
  let body = "";
  await ask((_, init) => {
    body = String(init.body);
    return answer("{}");
  });
  expect(body).toBe(
    JSON.stringify({
      model: everydayModel,
      input: [{ type: "text", text: "Sort." }],
      store: false,
      response_format: { type: "text", mime_type: "application/json", schema: { type: "object" } },
    }),
  );
});

test("says why there is no answer", async () => {
  const refused = (status: number, body: string) => ask(() => new Response(body, { status }));
  expect(await refused(400, '{"error":{"message":"Billing is not enabled"}}')).toMatchObject({ reason: "billing" });
  expect(await refused(429, "check your plan and billing details")).toMatchObject({ reason: "limit" });
  expect(await refused(429, "billing: requests per day")).toMatchObject({ reason: "used-up" });
  expect(await refused(400, "API_KEY_INVALID, billing")).toMatchObject({ reason: "key" });

  const stop = new AbortController();
  stop.abort();
  expect(await asked({ signal: stop.signal }, silent)).toEqual({ ok: false, reason: "failed", detail: "stopped" });
});

test("a stop is not a timeout", async () => {
  const running = new AbortController();
  expect(await asked({ signal: running.signal, timeoutMs: 10 }, silent)).toEqual({
    ok: false,
    reason: "failed",
    detail: "timed out",
  });

  const waiting = new AbortController();
  const answered = asked({ signal: waiting.signal }, silent);
  waiting.abort();
  expect(await answered).toMatchObject({ detail: "stopped" });

  // The headers have come, and the visitor stops while the body is read.
  for (const status of [200, 500]) {
    const reading = new AbortController();
    const body = () => {
      reading.abort();
      return Promise.reject(new Error("aborted"));
    };
    const response = { ok: status === 200, status, json: body, text: body } as unknown as Response;
    expect(await asked({ signal: reading.signal }, async () => response)).toEqual({
      ok: false,
      reason: "failed",
      detail: "stopped",
    });
  }
});
