"use client";

// The same groups as the headers, in the same order, for a screen that has no room for them. Each is
// closed until asked for, else they make screens of boxes.
import { useId, useState } from "react";
import type { Column } from "@/lib/events/query";
import { FilterPart } from "./filter-menu";
import { chosenText, columnNames, eventsCount, filterGroups, type Filtering } from "./filter-groups";

export function FilterPanel({
  filtering,
  priced,
  found,
  show,
  clear,
}: {
  filtering: Filtering;
  /** Whether any event states a price; without one there is nothing to choose. */
  priced: boolean;
  /** How many events the choices give, or `null` while they are not all here. */
  found: number | null;
  show: () => void;
  clear: () => void;
}) {
  const id = useId();
  const [open, setOpen] = useState<readonly Column[]>([]);
  return (
    <div className="flex flex-col gap-4 border border-line bg-surface p-3">
      <div className="grid items-start gap-x-6 sm:grid-cols-2 lg:grid-cols-3">
        {filterGroups
          .filter(({ column }) => column !== "price" || priced)
          .map(({ column, parts }) => {
            const shown = open.includes(column);
            const chosen = chosenText(filtering.query, parts);
            return (
              <section key={column} className="flex min-w-0 flex-col border-b border-line last:border-b-0">
                <h2>
                  <button
                    type="button"
                    className="flex min-h-12 w-full cursor-pointer items-center gap-2 text-left"
                    aria-expanded={shown}
                    aria-controls={shown ? `${id}-${column}` : undefined}
                    onClick={() => setOpen(shown ? open.filter((one) => one !== column) : [...open, column])}
                  >
                    <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                      <span>{columnNames[column]}</span>
                      {chosen && <span className="font-normal text-muted">: {chosen}</span>}
                    </span>
                    <svg aria-hidden viewBox="0 0 12 12" width="12" height="12" className={shown ? "rotate-180" : ""}>
                      <path d="m2 4 4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6" />
                    </svg>
                  </button>
                </h2>
                {shown && (
                  <div id={`${id}-${column}`} className="flex flex-col gap-2 pb-3">
                    {parts.map((part) => (
                      <FilterPart key={part} part={part} filtering={filtering} />
                    ))}
                  </div>
                )}
              </section>
            );
          })}
      </div>
      <div data-filter-bar className="sticky bottom-0 flex flex-wrap gap-2 border-t border-line bg-surface py-2">
        <button type="button" className="btn btn-primary" onClick={show}>
          {found === null ? "Show events" : `Show ${eventsCount(found)}`}
        </button>
        <button type="button" className="btn" onClick={clear}>
          Clear
        </button>
      </div>
    </div>
  );
}
