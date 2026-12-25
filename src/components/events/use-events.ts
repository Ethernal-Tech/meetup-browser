"use client";

import { useEffect, useState } from "react";
import type { EventList, MergedEvent } from "@/lib/events/types";
import { basePath } from "@/lib/site";

export type Loaded = { state: "loading" } | { state: "failed" } | { state: "ready"; readAt: string; events: MergedEvent[] };

/** One of the files of the events, read when it is first wanted. */
export function useEvents(name: "events" | "past", wanted: boolean): [Loaded, () => void] {
  const [loaded, setLoaded] = useState<Loaded>({ state: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [asked, setAsked] = useState(wanted);
  if (wanted && !asked) setAsked(true);

  useEffect(() => {
    if (!asked) return;
    const abort = new AbortController();
    fetch(`${basePath}/data/${name}.json`, { signal: abort.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const list = (await response.json()) as EventList;
        if (!Array.isArray(list.events)) throw new Error("not a list of events");
        setLoaded({ state: "ready", readAt: list.readAt, events: list.events });
      })
      .catch(() => {
        if (!abort.signal.aborted) setLoaded({ state: "failed" });
      });
    return () => abort.abort();
  }, [name, asked, attempt]);

  const retry = () => {
    setLoaded({ state: "loading" });
    setAttempt((count) => count + 1);
  };
  return [loaded, retry];
}
