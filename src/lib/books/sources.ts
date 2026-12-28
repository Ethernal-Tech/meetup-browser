// Who the books are from, and the licence of what this site takes from each.
import type { BookSource } from "./types";

export const bookSources: Record<BookSource, { name: string; url: string; licence: string | null }> = {
  otl: { name: "Open Textbook Library", url: "https://open.umn.edu/opentextbooks/", licence: "CC BY 4.0" },
  // Each of its books has its own licence; of its other words only facts are taken.
  openstax: { name: "OpenStax", url: "https://openstax.org/", licence: null },
  fpb: {
    name: "Free Programming Books",
    url: "https://github.com/EbookFoundation/free-programming-books",
    licence: "CC BY 4.0",
  },
};
