"use client";

// What stands above the table: the tabs, the search, two shortcuts and what is chosen. Below the
// width of the column headers, the button that opens the panel too.
import { useState } from "react";
import { flushSync } from "react-dom";
import { countryName } from "@/lib/events/labels";
import { chosenFilters, regionCountries } from "@/lib/events/list";
import { clearedQuery, listChange, notStated } from "@/lib/events/query";
import type { Filtering } from "./filter-groups";
import { FilterPanel } from "./filter-panel";

const kinds = [
  [null, "All"],
  ["meetup", "Meetups"],
  ["conference", "Conferences"],
] as const;

export function Filters({
  filtering,
  priced,
  found,
  focusCount,
  kept,
}: {
  filtering: Filtering;
  priced: boolean;
  found: number | null;
  /** How many saved events there are, `undefined` while that is not known, or `null` when none is saved. */
  kept: number | null | undefined;
  /** What was pressed goes away, so the focus moves to how many events there are now. */
  focusCount: () => void;
}) {
  const { query, change } = filtering;
  const [shown, setShown] = useState(false);
  const viewing = query.pick.length > 0 || query.saved;

  // A chip for each choice. The tabs and the search show their own.
  const chips = [
    ...chosenFilters(query)
      // The chip of "My list" stands beside the count, so that the table starts no lower.
      .filter(({ of }) => of !== "kind" && of !== "text" && of !== "saved")
      // How many of the picks there are, once it is known.
      .map((chip) => (chip.of === "pick" && found !== null ? { ...chip, label: `${chip.label} (${found})` } : chip)),
    ...(query.past && !viewing ? [{ label: "Past events", next: listChange(false) }] : []),
  ];
  const filtered = !query.saved && (chips.length > 0 || query.kind || query.text);
  // What is above the count goes first, then the focus moves to where the count now is.
  const clear = () => {
    flushSync(() => change(clearedQuery(query)));
    focusCount();
  };
  const region = query.where.includes("region");

  return (
    <search className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <div role="group" aria-label="Kind of event" className="flex">
          {kinds.map(([kind, name]) => (
            <button
              key={name}
              type="button"
              className={`tab ${query.kind === kind ? "tab-on" : ""}`}
              aria-pressed={query.kind === kind}
              onClick={() => change({ kind })}
            >
              {name}
            </button>
          ))}
        </div>
        {(kept !== null || query.saved) && (
          <button
            type="button"
            className={`chip ${query.saved ? "chip-on" : ""}`}
            aria-pressed={query.saved}
            onClick={() => change({ saved: !query.saved })}
          >
            My list{kept !== null && kept !== undefined && ` (${kept})`}
          </button>
        )}
        <input
          type="search"
          className="field min-w-0 flex-1 basis-64"
          aria-label="Search events"
          placeholder="Search title, organizer, city…"
          maxLength={100}
          value={query.text}
          onChange={(event) => change({ text: event.target.value }, query.text !== "")}
        />
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className={`chip ${region ? "chip-on" : ""}`}
            aria-pressed={region}
            onClick={() =>
              change({ where: region ? query.where.filter((one) => one !== "region") : [...query.where, "region"] })
            }
          >
            Serbia &amp; region
          </button>
          {/* It counts from today, so the past has none. */}
          {!query.past && (
            <button
              type="button"
              className={`chip ${query.when === "month" ? "chip-on" : ""}`}
              aria-pressed={query.when === "month"}
              onClick={() => change({ when: query.when === "month" ? null : "month", from: null, to: null })}
            >
              Next 30 days
            </button>
          )}
        </div>
        <button
          type="button"
          className="btn xl:hidden"
          aria-expanded={shown}
          aria-controls="filters"
          onClick={() => setShown(!shown)}
        >
          Filters{chips.length > 0 && ` (${chips.length})`}
          <span aria-hidden>{shown ? "▴" : "▾"}</span>
        </button>
      </div>

      <div id="filters" className="empty:hidden xl:hidden">
        {shown && (
          <FilterPanel
            filtering={filtering}
            priced={priced}
            found={found}
            show={() => {
              flushSync(() => setShown(false));
              focusCount();
            }}
            clear={() => {
              flushSync(() => setShown(false));
              clear();
            }}
          />
        )}
      </div>

      {filtered && (
        <div className="flex flex-wrap items-center gap-2">
          {chips.map(({ label, next, ...chip }) => (
            <button
              // An address can name one thing twice, under two spellings.
              key={"of" in chip ? `${chip.of} ${chip.value}` : label}
              type="button"
              data-chip
              className="chip chip-on max-w-full"
              aria-label={`Remove ${label}`}
              onClick={(event) => {
                // The chip goes, so the focus moves on: to another one, else to the count.
                const { nextElementSibling, previousElementSibling } = event.currentTarget;
                const other = [nextElementSibling, previousElementSibling].find((one) => one?.hasAttribute("data-chip"));
                if (other instanceof HTMLElement) other.focus();
                else focusCount();
                change(next);
              }}
            >
              <span className="truncate">{label}</span>
              <span aria-hidden>✕</span>
            </button>
          ))}
          <button type="button" className="min-h-10 cursor-pointer text-link underline" onClick={clear}>
            Clear all filters
          </button>
        </div>
      )}

      {region && !viewing && !query.where.includes("online") && !query.selected.country?.includes(notStated) && (
        <p className="text-sm text-muted">
          Serbia &amp; region is {regionCountries.map(countryName).join(", ")}. Events without a country, such as most
          online ones, are not included.
        </p>
      )}
    </search>
  );
}
