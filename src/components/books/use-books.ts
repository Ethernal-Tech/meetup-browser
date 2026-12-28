"use client";

import { useEffect, useState } from "react";
import { bookFormats } from "@/lib/books/query";
import { bookSources } from "@/lib/books/sources";
import type { Book } from "@/lib/books/types";
import { basePath } from "@/lib/site";

export type LoadedBooks =
  | { state: "loading" | "absent" | "failed" }
  | { state: "ready"; readAt: string; books: Book[] };

const isText = (value: unknown) => typeof value === "string";
const isTexts = (value: unknown) => Array.isArray(value) && value.every(isText);
const isSource = (value: unknown) => typeof value === "string" && Object.hasOwn(bookSources, value);
const orNull = (value: unknown, type: "string" | "number") => value === null || typeof value === type;

function isBook(value: unknown): boolean {
  const book = (value ?? {}) as Partial<Record<keyof Book, unknown>>;
  return (
    [book.id, book.title].every(isText) &&
    [book.authors, book.topics].every(isTexts) &&
    [book.licence, book.description, book.page].every((one) => orNull(one, "string")) &&
    [book.year, book.rating].every((one) => orNull(one, "number")) &&
    typeof book.reviews === "number" &&
    isSource(book.source) &&
    Array.isArray(book.alsoIn) &&
    book.alsoIn.every(isSource) &&
    Array.isArray(book.links) &&
    book.links.every((link) => isText(link?.url) && bookFormats.includes(link.kind))
  );
}

/** The file of the books, read when the tab is shown. */
export function useBooks(): [LoadedBooks, () => void] {
  const [loaded, setLoaded] = useState<LoadedBooks>({ state: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const abort = new AbortController();
    fetch(`${basePath}/data/books.json`, { signal: abort.signal })
      .then(async (response) => {
        // Until the first books were read, there is no file.
        if (response.status === 404) return setLoaded({ state: "absent" });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const { readAt, books } = (await response.json()) as { readAt?: unknown; books?: unknown };
        if (typeof readAt !== "string" || Number.isNaN(Date.parse(readAt))) throw new Error("no time of reading");
        if (!Array.isArray(books) || !books.every(isBook)) throw new Error("not a list of books");
        setLoaded({ state: "ready", readAt, books: books as Book[] });
      })
      .catch(() => {
        if (!abort.signal.aborted) setLoaded({ state: "failed" });
      });
    return () => abort.abort();
  }, [attempt]);

  const retry = () => {
    setLoaded({ state: "loading" });
    setAttempt((count) => count + 1);
  };
  return [loaded, retry];
}
