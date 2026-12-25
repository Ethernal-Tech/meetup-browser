// The only place that calls Gemini. The answer is untrusted: it is JSON, but may say anything.
import { everydayModel } from "./models";

const ADDRESS = "https://generativelanguage.googleapis.com/v1/interactions";
const TIMEOUT_MS = 90_000;

/**
 * Why there is no answer: `key` when Google refuses the key, `used-up` until the daily reset,
 * `limit` when the key had too much in one minute, `busy` when Google itself is overloaded, `failed`
 * for everything else.
 */
export type NoAnswer = "key" | "used-up" | "limit" | "busy" | "failed";
/** `detail` is safe to log: never the key, the prompt or anything the model wrote. */
export type Answer = { ok: true; data: unknown } | { ok: false; reason: NoAnswer; detail: string };

export interface Question {
  key: string;
  prompt: string;
  /** JSON Schema of the answer. Google gets it, but does not enforce all of it. */
  schema: object;
}

type Send = (address: string, init: RequestInit) => Promise<Response>;

/** Words come from outside, so only plain ones are repeated. */
const word = (value: unknown) => (typeof value === "string" && /^\w{1,40}$/.test(value) ? value : "unknown");

function parsed(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

interface Interaction {
  status?: unknown;
  steps?: { type?: unknown; content?: { type?: unknown; text?: unknown }[] }[];
}

/** The text of a finished answer, as JSON. */
function read(body: Interaction): Answer {
  const failed = (detail: string): Answer => ({ ok: false, reason: "failed", detail });
  // `incomplete` is an answer that was cut off, `failed` one that was blocked.
  if (body.status !== "completed") return failed(`status ${word(body.status)}`);
  const text = (body.steps ?? [])
    .filter((step) => step.type === "model_output")
    .flatMap((step) => step.content ?? [])
    .map((part) => (part.type === "text" && typeof part.text === "string" ? part.text : ""))
    .join("");
  const data = parsed(text);
  return data === undefined ? failed("the answer is not JSON") : { ok: true, data };
}

function refusal(status: number, text: string): Answer {
  // Google words this refusal in another shape than all others.
  if (status === 401 || status === 403 || /API_KEY_INVALID|API key not valid/i.test(text)) {
    return { ok: false, reason: "key", detail: `HTTP ${status}, key refused` };
  }
  const code = word((parsed(text) as { error?: { code?: unknown } } | undefined)?.error?.code);
  let reason: NoAnswer = "failed";
  if (status === 429) reason = code === "quota_exceeded" || /per ?day/i.test(text) ? "used-up" : "limit";
  else if (status === 503) reason = "busy";
  return { ok: false, reason, detail: `HTTP ${status}, ${code}` };
}

export async function askGemini(
  { key, prompt, schema }: Question,
  send: Send = fetch,
): Promise<Answer> {
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  try {
    const response = await send(ADDRESS, {
      method: "POST",
      signal,
      // A redirect would take the key along to another address.
      redirect: "error",
      credentials: "omit",
      referrerPolicy: "no-referrer",
      headers: { "x-goog-api-key": key, "content-type": "application/json" },
      body: JSON.stringify({
        model: everydayModel,
        input: [{ type: "text", text: prompt }],
        // Otherwise Google keeps the question and the answer for later requests to build on.
        store: false,
        response_format: { type: "text", mime_type: "application/json", schema },
      }),
    });
    if (!response.ok) return refusal(response.status, await response.text().catch(() => ""));
    return read(((await response.json()) ?? {}) as Interaction);
  } catch {
    return { ok: false, reason: "failed", detail: signal.aborted ? "timed out" : "no response" };
  }
}
