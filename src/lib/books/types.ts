// The free books of the Library, as `public/data/books.json` holds them.
import type { TopicId } from "../events/topics";

export type BookSource = "otl" | "openstax" | "fpb";

export interface BookLink {
  kind: "pdf" | "ebook" | "online";
  url: string;
}

export interface Book {
  id: string;
  title: string;
  authors: string[];
  year: number | null;
  topics: TopicId[];
  licence: string | null;
  description: string | null;
  rating: number | null;
  reviews: number;
  links: BookLink[];
  /** The page of the book at its source */
  page: string | null;
  source: BookSource;
  alsoIn: BookSource[];
}
