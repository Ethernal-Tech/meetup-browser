// Names the topics of new events, for the refresh. It runs on GitHub, never in the browser.
import { keywordTopics, namesADomain } from "../events/keywords";
import { topicGroups, topics, type TopicId } from "../events/topics";
import type { ListedEvent } from "../events/types";
import { askGemini, type Answer, type Question } from "./gemini";
import { between, untrusted } from "./prompt";

export const AT_ONCE = 60;
/** In one refresh. What is left over waits for the next. */
export const MOST_QUESTIONS = 20;
/** The free plan allows only some questions a minute. */
const PAUSE_MS = 5_000;
/** After too many questions in a minute, or when Google is overloaded. */
const AFTER_LIMIT_MS = 60_000;
const MOST_FAILURES = 3;
/** For all questions of one refresh. Google can be slow, and the job that asks is cut off later. */
const BUDGET_MINUTES = 15;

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
            description: "Four at most, the main one first, or none",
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

The topics, in their groups:
${Object.values(topicGroups)
  .map((group) => `${group.name}:\n${Object.entries(group.topics).map(([id, name]) => `- "${id}": ${name}`).join("\n")}`)
  .join("\n")}

Rules:
- An event has one to four topics, the main one first. A topic counts when the event is about it, not when the text only mentions it.
- A topic of the domain group counts only when the event is about digital technology or software in that domain. A medical, environmental or industrial event without that gets no topic of that group.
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
    found.set(event.id, [...new Set(named)].slice(0, 4));
  }
  // A text could have told the AI to give the others none, and an answer is kept for good. So when
  // most get none, that is not believed of an event that shows a topic by itself. It is asked again.
  const empty = [...found.values()].filter((named) => named.length === 0).length;
  if (found.size < 6 || empty <= found.size / 2) return found;
  for (const event of events) {
    const signs =
      event.topics?.length ||
      keywordTopics(event.title, event.description).length ||
      namesADomain(event.title, event.description);
    if (signs && found.get(event.id)?.length === 0) found.delete(event.id);
  }
  return found;
}

export async function sortTopics(
  key: string,
  events: ListedEvent[],
  {
    ask = askGemini,
    pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)),
    now = Date.now,
  }: {
    ask?: (question: Question) => Promise<Answer>;
    pause?: (ms: number) => Promise<void>;
    now?: () => number;
  } = {},
): Promise<{ found: Record<string, TopicId[]>; asked: number; problems: string[] }> {
  const found: Record<string, TopicId[]> = {};
  const problems: string[] = [];
  let asked = 0;
  let failures = 0;
  let wait = 0;
  const until = now() + BUDGET_MINUTES * 60_000;
  while (asked < MOST_QUESTIONS && asked * AT_ONCE < events.length) {
    if (now() >= until) {
      problems.push(`stopped after ${BUDGET_MINUTES} minutes`);
      break;
    }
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
    if (!answer.ok && (answer.reason === "limit" || answer.reason === "busy")) wait = AFTER_LIMIT_MS;
  }
  return { found, asked, problems };
}
