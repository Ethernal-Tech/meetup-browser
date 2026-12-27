// What the visitor says of themselves, kept by the browser. It goes to Google only with a question.
"use client";

import { useSyncExternalStore } from "react";
import { cut, MOST_PROFILE } from "./ai/chat";

const name = "meetup-profile";

/**
 * What holds for the visit when the browser refuses to keep a text, or to remove it: the text, or an
 * empty one. `null` while what the browser keeps is what holds.
 */
let held: string | null = null;
const listeners = new Set<() => void>();

const changed = () => listeners.forEach((listener) => listener());

/** A browser can refuse the storage itself, or any use of it. */
function attempt<T>(action: () => T): T | null {
  try {
    return action();
  } catch {
    return null;
  }
}

/**
 * The saved profile, or an empty text. It is read anew each time, so that what another tab forgot is
 * not sent.
 */
export function currentProfile(): string {
  if (held !== null) return held;
  // Whatever stands there, it need not be what this page wrote.
  const stored: unknown = attempt(() => localStorage.getItem(name));
  return typeof stored === "string" && stored.trim() ? cut(stored, MOST_PROFILE) : "";
}

/** Why the browser does not keep what holds: it would not take a text, or would not remove one. */
function unkept(): "held" | "stuck" | null {
  if (held === null) return null;
  return held ? "held" : "stuck";
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  // Another tab has changed it.
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

export function useProfile(): string {
  return useSyncExternalStore(subscribe, currentProfile, () => "");
}

export function useUnkept() {
  return useSyncExternalStore(subscribe, unkept, () => null);
}

/** `false` when the browser will not keep it, so that it is held only for the visit. */
export function saveProfile(text: string): boolean {
  if (!text.trim()) return forgetProfile();
  const profile = cut(text, MOST_PROFILE);
  try {
    localStorage.setItem(name, profile);
    held = null;
  } catch {
    held = profile;
    // The old one would be back after a reload.
    attempt(() => localStorage.removeItem(name));
  }
  changed();
  return held === null;
}

/** `false` when the browser will not remove it: it is no longer shown or sent, but may still be kept. */
export function forgetProfile(): boolean {
  try {
    localStorage.removeItem(name);
    held = null;
  } catch {
    held = "";
  }
  changed();
  return held === null;
}
