// The events that the visitor keeps with a star, kept by the browser: for each the ids that it was
// found by when it was starred.
"use client";

import { useSyncExternalStore } from "react";
import { idsOf } from "./events/list";
import type { MergedEvent } from "./events/types";

const name = "meetup-saved";
const mostEvents = 200;
const mostIds = 30;

/** What holds for the visit when the browser refuses to keep a change. */
let held: string[][] | null = null;
const listeners = new Set<() => void>();
const none: string[][] = [];
/** The last text that was read, so that the same text gives the same list. */
let last: { text: string; saved: string[][] } | null = null;

const isId = (id: unknown): id is string => typeof id === "string" && /^[a-z0-9-]{1,60}$/i.test(id);

/** Another site of the same owner can write what is kept, so anything of another form is dropped. */
function read(text: string): string[][] {
  let stored: unknown;
  try {
    stored = JSON.parse(text);
  } catch {
    return none;
  }
  if (!Array.isArray(stored)) return none;
  return stored
    .filter((ids): ids is string[] => Array.isArray(ids) && ids.length > 0 && ids.length <= mostIds && ids.every(isId))
    .slice(0, mostEvents);
}

export function currentSaved(): string[][] {
  if (held !== null) return held;
  let text: string | null;
  try {
    text = localStorage.getItem(name);
  } catch {
    return none;
  }
  if (!text) return none;
  if (last?.text !== text) last = { text, saved: read(text) };
  return last.saved;
}

/**
 * Stars an event, or takes its star off. When the list is full, the entries of which no id is in
 * `known`, the ids of both files of events, make room.
 */
export function toggleSaved(event: MergedEvent, known?: ReadonlySet<string>): "saved" | "removed" | "full" | "unkept" {
  const ids = idsOf(event);
  const before = currentSaved();
  let next = before.filter((entry) => !entry.some((id) => ids.includes(id)));
  const removing = next.length < before.length;
  if (!removing) {
    if (next.length >= mostEvents && known) next = next.filter((entry) => entry.some((id) => known.has(id)));
    if (next.length >= mostEvents) return "full";
    next = [...next, ids.slice(0, mostIds)];
  }
  let kept = true;
  try {
    localStorage.setItem(name, JSON.stringify(next));
    held = null;
  } catch {
    held = next;
    kept = false;
  }
  listeners.forEach((listener) => listener());
  return !kept ? "unkept" : removing ? "removed" : "saved";
}

export const savedIds = (saved: readonly string[][]): string[] => [...new Set(saved.flat())];

function subscribe(listener: () => void) {
  listeners.add(listener);
  // Another tab has changed it.
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

export function useSaved(): string[][] {
  return useSyncExternalStore(subscribe, currentSaved, () => none);
}
