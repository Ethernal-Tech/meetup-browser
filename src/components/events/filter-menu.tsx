"use client";

// The controls of a filter, as they stand in the menu of a column and in the panel.
import { useId, useState } from "react";
import { facetNames, periodNames } from "@/lib/events/labels";
import { facetOptions, placeOptions, type Option } from "@/lib/events/list";
import { dateProblem, listChange, periods, type Facet, type Query } from "@/lib/events/query";
import type { Filtering, Part } from "./filter-groups";

/** More than these are too many to scroll, so one types. */
const mostShown = 100;

const findWords: Record<string, string> = {
  Topic: "Find a topic",
  Country: "Find a country",
  Language: "Find a language",
};

/** A box for each value, with how many events it gives. */
function Choices({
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
  // What was chosen when the list was opened comes first, so that it can be taken off. A row does
  // not jump away from under the one who ticks it.
  const [first] = useState(chosen);
  const matching = options.filter(({ label }) => label.toLowerCase().includes(typed.trim().toLowerCase()));
  const shown = [...matching]
    .sort((a, b) => Number(first.includes(b.value)) - Number(first.includes(a.value)))
    .slice(0, mostShown);
  // Each group under its heading, in the order in which the options came. What has none comes last.
  // What was chosen stays above the headings.
  const rest = shown.filter(({ value }) => !first.includes(value));
  const groups = [...new Set(options.map(({ group }) => group))]
    .map((group) => ({ group, rows: rest.filter((option) => option.group === group) }))
    .filter(({ rows }) => rows.length > 0);

  const row = ({ value, label, count }: Option) => (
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
  );

  return (
    <fieldset>
      <legend className="text-sm text-muted">{name}</legend>
      {options.length > 10 && (
        <input
          type="search"
          className="field mb-2 w-full"
          aria-label={`Find in ${name.toLowerCase()}`}
          placeholder={name in findWords ? findWords[name] : "Type to find"}
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
        />
      )}
      {/* A menu scrolls as a whole; only the panel gives a long list a box of its own. */}
      <div className="max-h-72 overflow-y-auto [.menu_&]:max-h-none [.menu_&]:overflow-visible">
        {shown.filter(({ value }) => first.includes(value)).map(row)}
        {groups.map(({ group, rows }) =>
          group ? (
            <div key={group} role="group" aria-label={group}>
              <p aria-hidden className="mt-2 text-sm font-semibold">
                {group}
              </p>
              {rows.map(row)}
            </div>
          ) : (
            rows.map(row)
          ),
        )}
      </div>
      {matching.length === 0 && (
        <p className="text-muted">
          {name === "Country" ? "No such country. For a city, use the search at the top." : "Nothing found."}
        </p>
      )}
      {matching.length > mostShown && (
        <p className="text-sm text-muted">{matching.length - mostShown} more: type to find them.</p>
      )}
    </fieldset>
  );
}

/** Upcoming or past, a quick period, or a range of days. */
function Time({ query, clock, change }: Filtering) {
  const radios = useId();
  return (
    <div className="flex flex-col gap-2">
      <fieldset className="flex flex-wrap gap-x-4">
        <legend className="sr-only">Which events</legend>
        {[false, true].map((past) => (
          <label key={String(past)} className="flex min-h-9 cursor-pointer items-center gap-2">
            <input
              type="radio"
              name={radios}
              className="size-4 accent-link"
              checked={query.past === past}
              onChange={() => change(listChange(past))}
            />
            {past ? "Past" : "Upcoming"}
          </label>
        ))}
      </fieldset>
      {/* The quick periods count from today, so the past has none. */}
      {!query.past && (
        <div className="flex flex-wrap gap-2">
          {periods.map((when) => (
            <button
              key={when}
              type="button"
              className={`chip ${query.when === when ? "chip-on" : ""}`}
              aria-pressed={query.when === when}
              onClick={() => change({ when: query.when === when ? null : when, from: null, to: null })}
            >
              {periodNames[when]}
            </button>
          ))}
        </div>
      )}
      {(["from", "to"] as const).map((end) => (
        <label key={end} className="flex items-center justify-between gap-2">
          {end === "from" ? "From" : "To"}
          <input
            type="date"
            className="field"
            value={query[end] ?? ""}
            onChange={(event) => change({ [end]: event.target.value || null, when: null }, query[end] !== null)}
          />
        </label>
      ))}
      {dateProblem(query, clock.today) === "to-before-from" && <p role="alert">&quot;To&quot; is before &quot;From&quot;.</p>}
    </div>
  );
}

/** One part of the menu of a column. */
export function FilterPart({ part, filtering }: { part: Part; filtering: Filtering }) {
  const { events, query, clock, change } = filtering;

  if (part === "time") return <Time {...filtering} />;
  if (part === "places") {
    return (
      <Choices
        name="Quick places"
        options={placeOptions(events, query, clock)}
        chosen={query.where}
        onChange={(where) => change({ where: where as Query["where"] })}
      />
    );
  }
  const facet: Facet = part;
  return (
    <Choices
      name={facetNames[facet]}
      options={facetOptions(events, query, clock, facet)}
      chosen={query.selected[facet] ?? []}
      onChange={(values) => change({ selected: { ...query.selected, [facet]: values } })}
    />
  );
}
