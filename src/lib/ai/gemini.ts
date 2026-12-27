// The only place that calls Gemini. The answer is untrusted: it is JSON, but may say anything.
import { chatModels, everydayModel, type ChatModel } from "./models";

const ADDRESS = "https://generativelanguage.googleapis.com/v1/interactions";
const TIMEOUT_MS = 90_000;

/**
 * Why there is no answer: `key` when Google refuses the key, `used-up` until the daily reset,
 * `limit` when the key had too much in one minute, `busy` when Google itself is overloaded, `billing`
 * when Google wants a key with billing, `failed` for everything else.
 */
export type NoAnswer = "key" | "used-up" | "limit" | "busy" | "billing" | "failed";
/** `detail` is safe to log: never the key, the prompt or anything the model wrote. */
export type Answer = { ok: true; data: unknown } | { ok: false; reason: NoAnswer; detail: string };

export type Part = { type: "text"; text: string } | { type: "audio"; data: string; mime_type: string };
export type Step = { type: "user_input" | "model_output"; content: Part[] };

export interface Question {
  key: string;
  /** `everydayModel` when not given, and for any that is not in the list of the chat. */
  model?: ChatModel;
  /** A prompt alone, or the steps of a conversation. */
  input: string | Step[];
  system?: string;
  /** JSON Schema of the answer. Google gets it, but does not enforce all of it. */
  schema: object;
  /** The caller's "Stop". */
  signal?: AbortSignal;
  /** 90,000 when not given, as the refresh has it today. */
  timeoutMs?: number;
  /** How long the model thinks before it answers; its own default, next to none, when not given. */
  thinking?: "high";
}

type Send = (address: string, init: RequestInit) => Promise<Response>;

/** Words come from outside, so only what has the form of a code is repeated. A key has another. */
const word = (value: unknown) =>
  typeof value === "string" && /^([a-z_]{1,40}|[A-Z_]{1,40})$/.test(value) ? value : "unknown";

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

/** `other` is a model that the visitor chose instead of the default one. */
function refusal(status: number, text: string, other: boolean): Answer {
  // Google words this refusal in another shape than all others.
  // Of another model, a 403 can mean that the key may not use it: the key itself is then not refused.
  if (status === 401 || (status === 403 && !other) || /API_KEY_INVALID|API key not valid/i.test(text)) {
    return { ok: false, reason: "key", detail: `HTTP ${status}, key refused` };
  }
  const code = word((parsed(text) as { error?: { code?: unknown } } | undefined)?.error?.code);
  let reason: NoAnswer = "failed";
  if (status === 429) reason = code === "quota_exceeded" || /per ?day/i.test(text) ? "used-up" : "limit";
  else if (status === 503) reason = "busy";
  else if (status === 400 && /billing/i.test(text)) reason = "billing";
  return { ok: false, reason, detail: `HTTP ${status}, ${code}` };
}

/**
 * Aborts when the first of them does, with its reason. `AbortSignal.any` does this too, but not every
 * browser that the page runs in has it.
 */
function either(first: AbortSignal, second: AbortSignal): AbortSignal {
  const both = new AbortController();
  for (const one of [first, second]) {
    if (one.aborted) both.abort(one.reason);
    else one.addEventListener("abort", () => both.abort(one.reason), { once: true, signal: both.signal });
  }
  return both.signal;
}

export async function askGemini(
  { key, model, input, system, schema, signal: stop, timeoutMs = TIMEOUT_MS, thinking }: Question,
  send: Send = fetch,
): Promise<Answer> {
  const time = AbortSignal.timeout(timeoutMs);
  const signal = stop ? either(stop, time) : time;
  const ended = (): Answer => ({
    ok: false,
    reason: "failed",
    detail: !signal.aborted ? "no response" : stop && signal.reason === stop.reason ? "stopped" : "timed out",
  });
  const sent = chatModels.find(({ id }) => id === model)?.id ?? everydayModel;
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
        model: sent,
        system_instruction: system,
        input: typeof input === "string" ? [{ type: "text", text: input }] : input,
        // Otherwise Google keeps the question and the answer for later requests to build on.
        store: false,
        response_format: { type: "text", mime_type: "application/json", schema },
        generation_config: thinking && { thinking_level: thinking },
      }),
    });
    if (!response.ok) {
      // When the body does not come in time, the status still says why there is no answer.
      const text = await response.text().catch(() => "");
      return stop?.aborted ? ended() : refusal(response.status, text, sent !== everydayModel);
    }
    return read(((await response.json()) ?? {}) as Interaction);
  } catch {
    return ended();
  }
}
