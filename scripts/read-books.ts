// Reads the next part of the books and remembers them in `.books/`, from which `npm run data` writes
// `books.json`. See docs/sources.md.
import path from "node:path";
import { topics, type TopicId } from "../src/lib/events/topics";
import { allBooks, countBooks, pageLimit, readBooks, readExcluded, staleSources } from "./books/store";
import { politeGet } from "./get";

const root = path.join(import.meta.dirname, "..");
/** The GitHub Action caches it. */
const folder = path.join(root, ".books");

const get = {
  // The robots.txt of open.umn.edu asks for 120 seconds between requests.
  otl: politeGet({ pause: 120_000, largest: 5_000_000 }),
  // The other sources get one request in a second.
  weekly: politeGet({ largest: 10_000_000 }),
};
const { asked, page, round, problems } = await readBooks(folder, get, { limit: pageLimit(process.env.BOOKS_PAGES) });
console.log(`otl: ${asked} pages asked, next is page ${page} of round ${round}`);

const excluded = await readExcluded(path.join(root, "data/library-excluded.json"));
if (!excluded) problems.push("library-excluded.json is no list of ids and titles");
// A warning is shown on the page of the run.
for (const problem of [...problems, ...(await staleSources(folder, new Date()))]) console.log(`::warning::${problem}`);

for (const [source, count] of await countBooks(folder)) console.log(`${source}: ${count} books remembered`);
const books = await allBooks(folder, excluded ?? []);
console.log(`${books.length} books`);
for (const [id, name] of Object.entries(topics)) {
  console.log(`  ${name}: ${books.filter((book) => book.topics.includes(id as TopicId)).length}`);
}
