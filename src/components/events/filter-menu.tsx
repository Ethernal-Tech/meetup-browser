"use client";

import { useEffect, useRef, useState } from "react";
import type { Option } from "@/lib/events/list";

/** More than these are too many to scroll, so one types. */
const mostShown = 100;

/** Moves a menu to the left when it would end beyond the screen. */
function keepOnScreen(menu: HTMLDivElement | null) {
  if (!menu) return;
  menu.style.left = "0px";
  const beyond = menu.getBoundingClientRect().right - (document.documentElement.clientWidth - 8);
  if (beyond > 0) menu.style.left = `${-beyond}px`;
}

/** A button that opens the values of one filter. */
export function FilterMenu({
  name,
  options,
  chosen,
  onChange,
}: {
  name: string;
  options: Option[];
  chosen: string[];
  onChange: (values: string[]) => void;
}) {
  const [typed, setTyped] = useState("");
  const [open, setOpen] = useState(false);
  const menu = useRef<HTMLDetailsElement>(null);

  // A press elsewhere closes it, on something that takes no focus too.
  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => {
      if (menu.current && !menu.current.contains(event.target as Node)) menu.current.open = false;
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);
  const matching = options.filter(({ label }) => label.toLowerCase().includes(typed.trim().toLowerCase()));
  // The chosen ones first, so that they can be taken off.
  const shown = [...matching]
    .sort((a, b) => Number(chosen.includes(b.value)) - Number(chosen.includes(a.value)))
    .slice(0, mostShown);

  return (
    <details
      ref={menu}
      // Only one is open at a time.
      name="filter"
      className="relative"
      onToggle={(event) => setOpen(event.currentTarget.open)}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.currentTarget.open = false;
        event.currentTarget.querySelector("summary")?.focus();
      }}
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
      }}
    >
      <summary className={`chip ${chosen.length ? "chip-on" : ""}`}>
        {name}
        {chosen.length > 0 && ` (${chosen.length})`}
        <span aria-hidden>▾</span>
      </summary>
      {open && (
        <div className="menu" ref={keepOnScreen}>
          {options.length > 10 && (
            <input
              type="search"
              className="field w-full"
              aria-label={`Find in ${name.toLowerCase()}`}
              placeholder="Type to find"
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
            />
          )}
          <fieldset className="max-h-72 overflow-y-auto">
            <legend className="sr-only">{name}</legend>
            {shown.map(({ value, label, count }) => (
              <label key={value} className="flex min-h-9 cursor-pointer items-center gap-2 px-1 hover:bg-quiet">
                <input
                  type="checkbox"
                  className="size-4 shrink-0 accent-link"
                  checked={chosen.includes(value)}
                  onChange={(event) =>
                    onChange(event.target.checked ? [...chosen, value] : chosen.filter((one) => one !== value))
                  }
                />
                <span className="min-w-0 flex-1 break-words">{label}</span>
                <span className="text-sm text-muted">{count}</span>
              </label>
            ))}
          </fieldset>
          {matching.length === 0 && <p className="text-muted">Nothing found.</p>}
          {matching.length > mostShown && (
            <p className="text-sm text-muted">{matching.length - mostShown} more: type to find them.</p>
          )}
        </div>
      )}
    </details>
  );
}
