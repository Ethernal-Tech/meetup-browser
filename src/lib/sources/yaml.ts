import { parse } from "yaml";

/**
 * The longest of the real lists has 715,000 characters. A far longer file is a mistake or an attack,
 * and one full of faults takes gigabytes of memory.
 */
const longest = 2_000_000;

/** The list that a YAML file of a source holds. Every value in it is a text. */
export function yamlList<Row>(text: string): Row[] {
  if (text.length > longest) throw new Error("the answer is too long");
  const read: unknown = parse(text, {
    schema: "failsafe",
    // It would print its warnings itself, with the text of the source.
    logLevel: "error",
    // Looking for a key that stands twice takes minutes in a hostile file of very many keys.
    uniqueKeys: false,
    // To show where a fault is, it goes through the whole line for each one, which takes hours on a
    // long line full of them.
    prettyErrors: false,
    // Each one is looked for among all before it. The lists use none.
    maxAliasCount: 0,
    // For a key that is a list, it goes through all anchors before it, which can take hours.
    stringKeys: true,
  });
  if (!Array.isArray(read)) throw new Error("the answer is not a list");
  return read as Row[];
}
