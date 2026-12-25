"use client";

import { useEffect, useRef, useState } from "react";
import { sortWords } from "@/lib/events/labels";
import type { Column, Sort } from "@/lib/events/query";
import { FilterPart } from "./filter-menu";
import { columnNames, isChosen, partsOf, type Filtering, type Part } from "./filter-groups";

/** Moves a menu to the left when it would end beyond the screen. */
function keepOnScreen(menu: HTMLDivElement | null) {
  if (!menu) return;
  menu.style.left = "0px";
  const beyond = menu.getBoundingClientRect().right - (document.documentElement.clientWidth - 8);
  if (beyond > 0) menu.style.left = `${-beyond}px`;
}

/** The two orders of one column. */
function Order({ name, sort, filtering }: { name: string; sort: Sort; filtering: Filtering }) {
  const { query, change } = filtering;
  return (
    <fieldset className="flex flex-wrap gap-2">
      <legend className="text-sm text-muted">{name}</legend>
      {sortWords[sort].map((words, index) => {
        const descending = index === 1;
        const on = query.sort === sort && query.descending === descending;
        return (
          <button
            key={words}
            type="button"
            className={`chip ${on ? "chip-on" : ""}`}
            aria-pressed={on}
            onClick={() => change({ sort, descending })}
          >
            {words}
          </button>
        );
      })}
    </fieldset>
  );
}

/** The button in the header of a column, which opens its order and its filters. */
export function ColumnMenu({ column, filtering }: { column: Column; filtering: Filtering }) {
  const parts: readonly Part[] = partsOf(column) ?? [];
  const [open, setOpen] = useState(false);
  const menu = useRef<HTMLDetailsElement>(null);
  const active = parts.some((part) => isChosen(filtering.query, part));

  // A press elsewhere closes it, on something that takes no focus too.
  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => {
      if (menu.current && !menu.current.contains(event.target as Node)) menu.current.open = false;
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);

  return (
    <details
      ref={menu}
      // Only one is open at a time.
      name="filter"
      className="relative font-normal"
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
      <summary
        className={`column-filter ${active ? "column-filter-on" : ""}`}
        aria-label={`Filter and sort ${columnNames[column]}`}
      >
        {/* A funnel, filled while something of it is chosen: seen without colour too. */}
        <svg aria-hidden viewBox="0 0 14 14" width="14" height="14">
          <path
            d="M1.5 2h11L8.5 7v5l-3-1.5V7Z"
            fill={active ? "currentColor" : "none"}
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
        </svg>
      </summary>
      {open && (
        <div className="menu" ref={keepOnScreen}>
          <Order name="Sort" sort={column} filtering={filtering} />
          {/* A language has no column of its own, so it is sorted from the column that filters it. */}
          {column === "title" && <Order name="Sort by language" sort="language" filtering={filtering} />}
          {parts.map((part) => (
            <FilterPart key={part} part={part} filtering={filtering} />
          ))}
        </div>
      )}
    </details>
  );
}
