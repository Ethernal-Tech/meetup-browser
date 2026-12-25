import { parse } from "yaml";

/** The list that a YAML file of a source holds. Every value in it is a text. */
export function yamlList<Row>(text: string): Row[] {
  const read: unknown = parse(text, {
    schema: "failsafe",
    // It would print its warnings itself, with the text of the source.
    logLevel: "error",
    // Looking for a key that stands twice takes minutes in a hostile file of very many keys.
    uniqueKeys: false,
  });
  if (!Array.isArray(read)) throw new Error("the answer is not a list");
  return read as Row[];
}
