// Sends one real question of the chat, to see that Google takes it as it is built. It reads the
// events of `npm run data`, and prints the checked answer or why there is none. Only the owner of the
// key runs it, and types the key unseen, so that no history of commands holds it:
//   read -rs GEMINI_API_KEY && export GEMINI_API_KEY
//   npx jiti scripts/try-chat.ts [recording]
import { readFile } from "node:fs/promises";
import path from "node:path";
import { askChat } from "../src/lib/ai/chat";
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

const recording = process.argv[2];
let audio: { data: string; mime: string } | undefined;
if (recording) {
  const mime = sounds[path.extname(recording).toLowerCase()];
  if (!mime) stop(`The recording must end in one of ${Object.keys(sounds).join(", ")}.`);
  audio = { data: await readFile(recording, "base64"), mime };
}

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

const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
const answer = await askChat({
  key,
  question: audio ? "" : "AI conferences near Serbia in spring",
  audio,
  events,
  clock: { today: dayOf(new Date(), zone), zone },
  query: parseQuery(new URLSearchParams("kind=conference&topic=security&where=europe")),
  history: [
    { asked: "Which security conferences are coming up?", answered: earlier("Here are the security conferences.", []) },
    { asked: "Only those in Europe.", answered: earlier("Only those in Europe now.", ["europe"]) },
  ],
  mark: crypto.randomUUID(),
});

if (!answer.ok) stop(`No answer: ${answer.reason} (${answer.detail})`);
console.log(JSON.stringify(answer.reply, null, 2));
