"use client";

import { useCallback, useEffect, useState } from "react";
import { defaultQuery, parseQuery, toSearch, type Query } from "@/lib/events/query";

const fromAddress = () =>
  typeof window === "undefined" ? defaultQuery : parseQuery(new URLSearchParams(window.location.search));

/**
 * What the list shows. It stands in the address too, so that it can be shared, but the fields read it
 * from here: a field that waits for the address jumps under the one who types in it.
 */
export function useQuery(): [Query, (next: Partial<Query>, replace?: boolean) => void] {
  const [query, setQuery] = useState(fromAddress);

  useEffect(() => {
    const read = () => setQuery(fromAddress());
    window.addEventListener("popstate", read);
    return () => window.removeEventListener("popstate", read);
  }, []);

  const change = useCallback(
    // `replace` while one value is being typed, else each key would be a step back.
    (next: Partial<Query>, replace = false) => {
      const changed = { ...query, page: 1, ...next };
      setQuery(changed);
      window.history[replace ? "replaceState" : "pushState"](null, "", `${window.location.pathname}${toSearch(changed)}`);
    },
    [query],
  );
  return [query, change];
}
