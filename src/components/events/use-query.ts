"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { changedQuery, defaultQuery, parseQuery, toSearch, viewsLeft, type Query } from "@/lib/events/query";
import { basePath } from "@/lib/site";

// Next writes the address of a page that a `Link` leads to only after it has rendered it once, so
// until then the address is that of the page that was left.
const fromAddress = () =>
  typeof window === "undefined" || window.location.pathname !== `${basePath}/`
    ? defaultQuery
    : parseQuery(new URLSearchParams(window.location.search));

/**
 * What the list shows. It stands in the address too, so that it can be shared, but the fields read it
 * from here: a field that waits for the address jumps under the one who types in it.
 */
export function useQuery(): [Query, (next: Partial<Query>, replace?: boolean) => void, () => void] {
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
      const changed = changedQuery(before, viewsLeft(next));
      latest.current = changed;
      setQuery(changed);
      // Back returns to a view, also from a field that replaces.
      const left = (before.pick.length > 0 && changed.pick.length === 0) || (before.saved && !changed.saved);
      const how = replace && !left ? "replaceState" : "pushState";
      // A step that opens a panel is marked, so that closing the panel can take it back.
      const state = next.open ? { panel: true } : null;
      window.history[how](state, "", `${window.location.pathname}${toSearch(changed)}`);
    },
    [],
  );

  const close = useCallback(() => {
    // A shared address has no step of the list before it, which going back would leave.
    if (window.history.state?.panel) window.history.back();
    else change({ open: null }, true);
  }, [change]);
  return [query, change, close];
}
