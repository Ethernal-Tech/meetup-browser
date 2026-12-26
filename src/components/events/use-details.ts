"use client";

import { useEffect, useState } from "react";
import { basePath } from "@/lib/site";

/** `events` holds what the file holds under the ids, of any shape: read it with `detailOf`. */
export type Details = { state: "loading" } | { state: "failed" } | { state: "ready"; events: object };

/** The file of what the organizers' pages say, read when it is first wanted. */
export function useDetails(wanted: boolean): [Details, () => void] {
  const [loaded, setLoaded] = useState<Details>({ state: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [asked, setAsked] = useState(wanted);
  if (wanted && !asked) setAsked(true);

  useEffect(() => {
    if (!asked) return;
    const abort = new AbortController();
    fetch(`${basePath}/data/details.json`, { signal: abort.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const file = (await response.json()) as { events?: unknown } | null;
        const events = file?.events;
        if (typeof events !== "object" || events === null || Array.isArray(events)) throw new Error("not the details");
        setLoaded({ state: "ready", events });
      })
      .catch(() => {
        if (!abort.signal.aborted) setLoaded({ state: "failed" });
      });
    return () => abort.abort();
  }, [asked, attempt]);

  const retry = () => {
    setLoaded({ state: "loading" });
    setAttempt((count) => count + 1);
  };
  return [loaded, retry];
}
