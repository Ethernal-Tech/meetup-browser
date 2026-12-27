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
/** Whether the browser may still keep an older text than the one that is held. */
let old = false;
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
 * At most as long as a profile may be, and well-formed: another site of the same owner can write what
 * is kept, with halves of characters anywhere in it. With the `u` flag a whole character of two
 * halves is one, so only a lone half matches.
 */
const clean = (text: string) => cut(text.replace(/\p{Surrogate}/gu, "\uFFFD"), MOST_PROFILE);

/**
 * The saved profile, or an empty text. It is read anew each time, so that what another tab forgot is
 * not sent.
 */
export function currentProfile(): string {
  if (held !== null) return held;
  // Whatever stands there, it need not be what this page wrote.
  const stored: unknown = attempt(() => localStorage.getItem(name));
  return typeof stored === "string" && stored.trim() ? clean(stored) : "";
}

/**
 * Why the browser does not keep what holds: it would not take a text, and maybe not remove the old
 * one either, or it would not remove the text that was forgotten.
 */
export function currentUnkept(): "held" | "held-old" | "stuck" | null {
  if (held === null) return null;
  if (!held) return "stuck";
  return old ? "held-old" : "held";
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
  return useSyncExternalStore(subscribe, currentUnkept, () => null);
}

/** `false` when the browser will not keep it, so that it is held only for the visit. */
export function saveProfile(text: string): boolean {
  if (!text.trim()) return forgetProfile();
  const profile = clean(text);
  try {
    localStorage.setItem(name, profile);
    held = null;
  } catch {
    held = profile;
    try {
      // The old one would be back after a reload.
      localStorage.removeItem(name);
      old = false;
    } catch {
      // Unless it is known that there is none.
      old = attempt(() => localStorage.getItem(name) === null) !== true;
    }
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
