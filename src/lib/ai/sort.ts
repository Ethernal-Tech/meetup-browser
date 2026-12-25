// Names the topics of new events, for the refresh. It runs on GitHub, never in the browser.
import { topics, type TopicId } from "../events/topics";
import type { ListedEvent } from "../events/types";
import { askGemini, type Answer, type Question } from "./gemini";
import { between, untrusted } from "./prompt";

export const AT_ONCE = 60;
/** In one refresh. What is left over waits for the next. */
export const MOST_QUESTIONS = 20;
/** The free plan allows only some questions a minute. */
const PAUSE_MS = 5_000;
const AFTER_LIMIT_MS = 60_000;
const MOST_FAILURES = 3;

const ids = Object.keys(topics) as TopicId[];
const schema = {
  type: "object",
  properties: {
    events: {
      type: "array",
      description: "Every event below exactly once",
      items: {
        type: "object",
        properties: {
          number: { type: "integer", description: "The number of the event" },
          // No limit, because Google refuses long formats. What is too much is dropped in code.
          topics: {
            type: "array",
            items: { type: "string", enum: ids },
            description: "Three at most, the main one first, or none",
          },
        },
        required: ["number", "topics"],
      },
    },
  },
  required: ["events"],
};

function prompt(events: ListedEvent[]): string {
  const mark = crypto.randomUUID();
  const texts = events.map((event, i) => {
    const lines = [
      `Title: ${event.title}`,
      event.organizer && `Organizer: ${event.organizer}`,
      event.topics?.length && `Hints: ${event.topics.join(", ")}`,
      event.description && `Description: ${event.description}`,
    ];
    return between(`EVENT ${i + 1}`, mark, lines.filter(Boolean).join("\n"));
  });
  return `You sort meetups and conferences, for a list for people who work in technology and business. Name the topics of each event below.

The topics:
${ids.map((id) => `- "${id}": ${topics[id]}`).join("\n")}

Rules:
- An event has one to three topics, the main one first. A topic counts when the event is about it, not when the text only mentions it.
- Give no topic when the event is about none of them, such as a language class, a dance, a hike or a board game evening.
- "networking" is for events whose purpose is that people meet, not for computer networks.
- Hints say what the list that the event comes from named. They may be wrong or too few.
- Use only what is written.
- ${untrusted(mark)}

${texts.join("\n\n")}

Now give the topics of each event by the rules above.`;
}

/** The topics of the events of one question, or `null` when the answer has another form. */
function read(data: unknown, events: ListedEvent[]): Map<string, TopicId[]> | null {
  const rows = (data as { events?: unknown } | null)?.events;
  if (!Array.isArray(rows)) return null;
  const found = new Map<string, TopicId[]>();
  for (const row of rows as { number?: unknown; topics?: unknown }[]) {
    const event = typeof row?.number === "number" ? events[row.number - 1] : undefined;
    if (!event || !Array.isArray(row.topics) || found.has(event.id)) continue;
    const named = row.topics.filter((topic): topic is TopicId => ids.includes(topic as TopicId));
    found.set(event.id, [...new Set(named)].slice(0, 3));
  }
  // A text could have told the AI to give the others none, and an answer is kept for good.
  const empty = [...found.values()].filter((named) => named.length === 0).length;
  if (found.size < 6 || empty <= found.size / 2) return found;
  return new Map([...found].filter(([, named]) => named.length > 0));
}

export async function sortTopics(
  key: string,
  events: ListedEvent[],
  {
    ask = askGemini,
    pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)),
  }: { ask?: (question: Question) => Promise<Answer>; pause?: (ms: number) => Promise<void> } = {},
): Promise<{ found: Record<string, TopicId[]>; asked: number; problems: string[] }> {
  const found: Record<string, TopicId[]> = {};
  const problems: string[] = [];
  let asked = 0;
  let failures = 0;
  let wait = 0;
  while (asked < MOST_QUESTIONS && asked * AT_ONCE < events.length) {
    if (wait) await pause(wait);
    const batch = events.slice(asked * AT_ONCE, (asked + 1) * AT_ONCE);
    const answer = await ask({ key, prompt: prompt(batch), schema });
    asked += 1;
    wait = PAUSE_MS;
    const named = answer.ok ? read(answer.data, batch) : null;
    if (named) {
      failures = 0;
      Object.assign(found, Object.fromEntries(named));
      continue;
    }
    problems.push(`question ${asked}: ${answer.ok ? "the answer has another shape" : answer.detail}`);
    if (!answer.ok && (answer.reason === "key" || answer.reason === "used-up")) break;
    if (++failures === MOST_FAILURES) break;
    if (!answer.ok && answer.reason === "limit") wait = AFTER_LIMIT_MS;
  }
  return { found, asked, problems };
}
