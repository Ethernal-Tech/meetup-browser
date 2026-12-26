"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { defaultQuery, parseQuery, toSearch, viewsLeft, type Query } from "@/lib/events/query";

const fromAddress = () =>
  typeof window === "undefined" ? defaultQuery : parseQuery(new URLSearchParams(window.location.search));

/**
 * What the list shows. It stands in the address too, so that it can be shared, but the fields read it
 * from here: a field that waits for the address jumps under the one who types in it.
 */
export function useQuery(): [Query, (next: Partial<Query>, replace?: boolean) => void] {
  const [query, setQuery] = useState(fromAddress);
  // A change builds on this, so that an answer that comes late does not undo what was chosen since.
  const latest = useRef(query);

  useEffect(() => {
    const read = () => {
      latest.current = fromAddress();
      setQuery(latest.current);
    };
    window.addEventListener("popstate", read);
    return () => window.removeEventListener("popstate", read);
  }, []);

  const change = useCallback(
    // `replace` while one value is being typed, else each key would be a step back.
    (next: Partial<Query>, replace = false) => {
      const before = latest.current;
      const changed = { ...before, page: 1, ...viewsLeft(next) };
      latest.current = changed;
      setQuery(changed);
      // Back returns to the picks, also from a field that replaces.
      const left = before.pick.length > 0 && changed.pick.length === 0;
      const how = replace && !left ? "replaceState" : "pushState";
      window.history[how](null, "", `${window.location.pathname}${toSearch(changed)}`);
    },
    [],
  );
  return [query, change];
}
