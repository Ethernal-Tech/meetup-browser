"use client";

// The same groups as the headers, in the same order, for a screen that has no room for them.
import { useId } from "react";
import { FilterPart } from "./filter-menu";
import { columnNames, eventsCount, filterGroups, type Filtering } from "./filter-groups";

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
  return (
    <div className="flex flex-col gap-4 border border-line bg-surface p-3">
      <div className="grid items-start gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
        {filterGroups
          .filter(({ column }) => column !== "price" || priced)
          .map(({ column, parts }) => (
            <section key={column} aria-labelledby={`${id}-${column}`} className="flex min-w-0 flex-col gap-2">
              <h2 id={`${id}-${column}`}>{columnNames[column]}</h2>
              {parts.map((part) => (
                <FilterPart key={part} part={part} filtering={filtering} />
              ))}
            </section>
          ))}
      </div>
      <div className="sticky bottom-0 flex flex-wrap gap-2 border-t border-line bg-surface py-2">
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
