"use client";

import { useSyncExternalStore } from "react";

// public/theme.js applies the stored choice before the page is drawn; `data-theme` on <html> holds
// the choice from then on, and nothing there stands for the theme of the system.
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
const chosen = () => document.documentElement.dataset.theme ?? "system";

function choose(theme: string) {
  const forced = theme === "light" || theme === "dark" ? theme : null;
  if (forced) document.documentElement.dataset.theme = forced;
  else delete document.documentElement.dataset.theme;
  try {
    if (forced) localStorage.setItem("theme", forced);
    else localStorage.removeItem("theme");
  } catch {
    // Storage is blocked: the choice holds for this visit.
  }
  listeners.forEach((listener) => listener());
}

export function ThemeSwitch() {
  // The built page knows no choice, so it shows the one of the system.
  const theme = useSyncExternalStore(subscribe, chosen, () => "system");
  return (
    <label className="flex items-center gap-2 text-sm">
      {/* On a phone the header has no room for the word; the field keeps its name. */}
      <span className="max-sm:sr-only">Theme</span>
      <select className="field" value={theme} onChange={(event) => choose(event.target.value)}>
        <option value="system">System</option>
        <option value="light">Light</option>
        <option value="dark">Dark</option>
      </select>
    </label>
  );
}
