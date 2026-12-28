/** The words of a text, without their case and without years. */
const wordsIn = (text: string) =>
  text
    .toLowerCase()
    .split(/[^\p{L}\p{M}\p{N}]+/u)
    .filter((word) => word !== "" && !/^(19|20)\d\d$/.test(word));

/** A description that is worth showing under a title: one that says at least a word that the title does not. */
export function worthReading(description: string | null | undefined, title: string): string | undefined {
  if (!description) return undefined;
  const inTitle = new Set(wordsIn(title));
  return wordsIn(description).some((word) => !inTitle.has(word)) ? description : undefined;
}
