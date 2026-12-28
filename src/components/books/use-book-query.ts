"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { booksSearch, changedBooks, defaultBookQuery, parseBooks, type BookQuery } from "@/lib/books/query";
import { basePath } from "@/lib/site";

// Next writes the address of a page that a `Link` leads to only after it has rendered it once, so
// until then the address is that of the page that was left.
const fromAddress = () =>
  typeof window === "undefined" || window.location.pathname !== `${basePath}/library/`
    ? defaultBookQuery
    : parseBooks(new URLSearchParams(window.location.search));

/** What the Library shows. It stands in the address too, as for the events. */
export function useBookQuery(): [BookQuery, (next: Partial<BookQuery>, replace?: boolean) => void] {
  const [query, setQuery] = useState(fromAddress);
  const latest = useRef(query);

  useEffect(() => {
    const read = () => {
      latest.current = fromAddress();
      setQuery(latest.current);
    };
    window.addEventListener("popstate", read);
    return () => window.removeEventListener("popstate", read);
  }, []);

  // `replace` while one value is being typed, else each key would be a step back.
  const change = useCallback((next: Partial<BookQuery>, replace = false) => {
    latest.current = changedBooks(latest.current, next);
    setQuery(latest.current);
    const how = replace ? "replaceState" : "pushState";
    window.history[how](null, "", `${window.location.pathname}${booksSearch(latest.current)}`);
  }, []);
  return [query, change];
}
