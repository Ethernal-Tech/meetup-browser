// Sends one real question of the chat, to see that Google takes it as it is built. It reads the
// events of `npm run data`, and prints the checked answer or why there is none. Only the owner of the
// key runs it, and types the key unseen, so that no history of commands holds it:
//   read -rs GEMINI_API_KEY && export GEMINI_API_KEY
//   npx jiti scripts/try-chat.ts [recording]
// With `--compare` it sends one question to a few models, one after the other, to see which answers
// best:
//   npx jiti scripts/try-chat.ts --compare "<question>" | <recording>
import { readFile } from "node:fs/promises";
import path from "node:path";
import { askChat } from "../src/lib/ai/chat";
import { askGemini } from "../src/lib/ai/gemini";
import { everydayModel } from "../src/lib/ai/models";
import { dayOf } from "../src/lib/events/list";
import { parseQuery } from "../src/lib/events/query";
import type { EventList } from "../src/lib/events/types";

/** By the ending of the file. */
const sounds: Record<string, string> = {
  ".webm": "audio/webm",
  ".ogg": "audio/ogg",
  ".m4a": "audio/m4a",
  // Such a file from Safari is sent as M4A.
  ".mp4": "audio/m4a",
  ".mp3": "audio/mp3",
  ".wav": "audio/wav",
};

/** What `--compare` sends the question to. The first is what the site asks. */
const variants: { name: string; model: string; thinking?: string }[] = [
  { name: `${everydayModel}, as the site asks`, model: everydayModel, thinking: "high" },
  { name: `${everydayModel}, without thinking first`, model: everydayModel },
  { name: "gemini-3.8-flash", model: "gemini-3.8-flash" },
];

function stop(why: string): never {
  console.error(why);
  process.exit(1);
}

const key = process.env.GEMINI_API_KEY;
if (!key) stop("Set GEMINI_API_KEY to your own key of Google AI Studio.");

const file = path.join(import.meta.dirname, "../public/data/events.json");
const { events } = JSON.parse(
  await readFile(file, "utf8").catch(() => stop("There are no events. Run `npm run data` first.")),
) as EventList;

const comparing = process.argv[2] === "--compare";
const given = process.argv[comparing ? 3 : 2];
if (comparing && !given) stop("Give a question in quotes, or a recording, after --compare.");
/** A question has spaces; the name of a recording is taken to have none. */
const typed = comparing && given && !(path.extname(given).toLowerCase() in sounds) ? given : undefined;

let audio: { data: string; mime: string } | undefined;
if (given && !typed) {
  const mime = sounds[path.extname(given).toLowerCase()];
  if (!mime) stop(`The recording must end in one of ${Object.keys(sounds).join(", ")}.`);
  audio = { data: await readFile(given, "base64"), mime };
}

const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
const clock = { today: dayOf(new Date(), zone), zone };
const asking = { key, audio, events, clock, mark: crypto.randomUUID() };

async function once() {
  /** An earlier answer, as the history keeps one. */
  const earlier = (reply: string, where: string[]) =>
    JSON.stringify({
      heard: null,
      reply,
      filters: {
        text: null,
        kind: "conference",
        topics: ["security"],
        formats: [],
        countries: [],
        where,
        from: null,
        to: null,
      },
      picks: [],
    });
  const answer = await askChat({
    ...asking,
    question: audio ? "" : "AI conferences near Serbia in spring",
    query: parseQuery(new URLSearchParams("kind=conference&topic=security&where=europe")),
    history: [
      { asked: "Which security conferences are coming up?", answered: earlier("Here are the security conferences.", []) },
      { asked: "Only those in Europe.", answered: earlier("Only those in Europe now.", ["europe"]) },
    ],
  });
  if (!answer.ok) stop(`No answer: ${answer.reason} (${answer.detail})`);
  console.log(JSON.stringify(answer.reply, null, 2));
}

/** Without an earlier conversation or filters, so that only the model differs. */
async function compare() {
  for (const { name, model, thinking } of variants) {
    console.log(`\n=== ${name}`);
    const started = Date.now();
    const answer = await askChat(
      { ...asking, question: typed ?? "", query: parseQuery(new URLSearchParams()), history: [] },
      (question) =>
        // A model that thinks takes longer than the site waits.
        askGemini({ ...question, timeoutMs: 180_000 }, (address, init) =>
          fetch(address, {
            ...init,
            body: JSON.stringify({
              ...JSON.parse(String(init.body)),
              model,
              generation_config: thinking ? { thinking_level: thinking } : undefined,
            }),
          }),
        ),
    );
    const seconds = Math.round((Date.now() - started) / 1000);
    if (!answer.ok) {
      console.log(`No answer after ${seconds} s: ${answer.reason} (${answer.detail})`);
      continue;
    }
    const { reply, heard, filters, picks } = answer.reply;
    console.log(`Answered after ${seconds} s.`);
    if (heard) console.log(`Heard: ${heard}`);
    console.log(`Reply: ${reply}`);
    if (filters) console.log(`Filters: ${JSON.stringify(filters)}`);
    console.log(`Picks: ${picks.length}`);
    for (const { id } of picks) {
      const event = events.find((one) => one.id === id);
      if (event) console.log(`  ${event.startsAt.slice(0, 10)}  ${event.city ?? "-"}  ${event.title}`);
    }
  }
}

await (comparing ? compare() : once());
