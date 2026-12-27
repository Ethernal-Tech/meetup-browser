// The visitor's own key of Google. It goes nowhere from here but into the header of a request to Google.
"use client";

import { useSyncExternalStore } from "react";
import { basePath, siteUrl } from "../site";

const name = "meetup-gemini-key";
const form = /^[!-~]{20,200}$/;

/**
 * Whether other sites stand on the same address, and so can read what the browser keeps for it. An
 * address that is not known counts as shared.
 */
export function isShared(path: string, address: string): boolean {
  const host = attempt(() => new URL(address).hostname);
  return path !== "" || host === null || host === "github.io" || host.endsWith(".github.io");
}

/** The key while the page is open, also where nothing may be stored or a browser refuses to. */
let held: string | null = null;
const listeners = new Set<() => void>();

/** A browser can refuse the storage itself, or any use of it. */
function attempt<T>(action: () => T): T | null {
  try {
    return action();
  } catch {
    return null;
  }
}

function dropStored() {
  attempt(() => localStorage.removeItem(name));
  attempt(() => sessionStorage.removeItem(name));
}

export function currentKey(): string | null {
  if (isShared(basePath, siteUrl)) {
    dropStored();
    return held;
  }
  const stored = attempt(() => sessionStorage.getItem(name)) ?? attempt(() => localStorage.getItem(name));
  return held ?? (stored && form.test(stored) ? stored : null);
}

const changed = () => listeners.forEach((listener) => listener());

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** `null` while there is none, and in the built page. */
export function useKey(): string | null {
  return useSyncExternalStore(subscribe, currentKey, () => null);
}

/** `false`, and nothing is kept, for what does not have the form of a key. */
export function saveKey(key: string, remember: boolean): boolean {
  if (!form.test(key)) return false;
  held = key;
  dropStored();
  if (!isShared(basePath, siteUrl)) attempt(() => (remember ? localStorage : sessionStorage).setItem(name, key));
  changed();
  return true;
}

export function forgetKey(): void {
  held = null;
  dropStored();
  changed();
}
