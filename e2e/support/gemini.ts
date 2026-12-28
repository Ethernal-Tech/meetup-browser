// Answers for Google, so that no test calls it.
import type { Page, Route } from "@playwright/test";

/** What the page sent, as far as the tests read it. */
export interface Sent {
  model: string;
  generation_config?: { thinking_level: string };
  system_instruction: string;
  input: { type: string; content: { type: string; text: string; data?: string; mime_type?: string }[] }[];
  store: boolean;
}

export type Answer =
  /** What the model says. */
  | { reply: string; heard?: string | null; filters?: object | null; picks?: { number: number; why: string }[] }
  /** A finished answer with this text, whatever it is. */
  | { text: string }
  | { status: number; body?: unknown }
  | "offline";

/** An answer that comes when the test says so. */
export function held() {
  let release!: (answer: Answer) => void;
  const answer = new Promise<Answer>((resolve) => (release = resolve));
  return { answer, release };
}

const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };

function respond(route: Route, answer: Answer | undefined) {
  if (answer === undefined || answer === "offline") return route.abort();
  if ("status" in answer) return route.fulfill({ status: answer.status, headers: cors, json: answer.body ?? {} });
  const text = "text" in answer ? answer.text : JSON.stringify(answer);
  const step = { type: "model_output", content: [{ type: "text", text }] };
  return route.fulfill({ headers: cors, json: { status: "completed", steps: [step] } });
}

/** Fulfils the requests to Google with the answers in turn, and returns what was sent. */
export async function answerGemini(page: Page, answers: (Answer | Promise<Answer>)[]): Promise<Sent[]> {
  const sent: Sent[] = [];
  await page.route("https://generativelanguage.googleapis.com/**", async (route) => {
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    const number = sent.push(route.request().postDataJSON() as Sent) - 1;
    const answer = await answers[number];
    // The page may have stopped waiting.
    await respond(route, answer).catch(() => {});
  });
  return sent;
}
