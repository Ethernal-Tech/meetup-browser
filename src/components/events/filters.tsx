"use client";

import { useState } from "react";
import { labelOf } from "@/lib/events/labels";
import { facetOptions, type Clock } from "@/lib/events/list";
import { defaultQuery, facets, type Facet, type Query } from "@/lib/events/query";
import type { MergedEvent } from "@/lib/events/types";
import { FilterMenu } from "./filter-menu";

const facetNames: Record<Facet, string> = {
  topic: "Topic",
  format: "Format",
  country: "Country",
  city: "City",
  language: "Language",
  price: "Price",
  organizer: "Organizer",
  provider: "Registration on",
  source: "Source",
};

const kinds = [
  [null, "All"],
  ["meetup", "Meetups"],
  ["conference", "Conferences"],
] as const;
const places = [
  ["online", "Online"],
  ["region", "Serbia & region"],
  ["europe", "Europe"],
] as const;
const periods = [
  ["today", "Today"],
  ["week", "Next 7 days"],
  ["month", "Next 30 days"],
] as const;

export function Filters({
  events,
  query,
  clock,
  change,
}: {
  events: MergedEvent[];
  query: Query;
  clock: Clock;
  /** `typing` keeps one entry in the history for a whole word. */
  change: (next: Partial<Query>, typing?: boolean) => void;
}) {
  const [shown, setShown] = useState(false);
  const select = (facet: Facet, values: string[]) => change({ selected: { ...query.selected, [facet]: values } });
  const chosen = facets.flatMap((facet) => (query.selected[facet] ?? []).map((value) => [facet, value] as const));
  const filtered =
    chosen.length > 0 || query.kind || query.text || query.where || query.when || query.from || query.to || query.past;

  return (
    <search className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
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
        <input
          type="search"
          className="field min-w-0 flex-1 basis-64"
          aria-label="Search events"
          placeholder="Search title, organizer, city…"
          maxLength={100}
          value={query.text}
          onChange={(event) => change({ text: event.target.value }, true)}
        />
        <button
          type="button"
          className="btn lg:hidden"
          aria-expanded={shown}
          aria-controls="filters"
          onClick={() => setShown(!shown)}
        >
          Filters{chosen.length > 0 && ` (${chosen.length})`}
        </button>
      </div>

      <div id="filters" className={`${shown ? "flex" : "hidden"} flex-col gap-3 lg:flex`}>
        <div className="flex flex-wrap items-center gap-2">
          {places.map(([where, name]) => (
            <button
              key={where}
              type="button"
              className={`chip ${query.where === where ? "chip-on" : ""}`}
              aria-pressed={query.where === where}
              onClick={() => change({ where: query.where === where ? null : where })}
            >
              {name}
            </button>
          ))}
          <span className="mx-1 hidden h-6 border-l border-line sm:block" />
          {!query.past &&
            periods.map(([when, name]) => (
              <button
                key={when}
                type="button"
                className={`chip ${query.when === when ? "chip-on" : ""}`}
                aria-pressed={query.when === when}
                onClick={() => change({ when: query.when === when ? null : when, from: null, to: null })}
              >
                {name}
              </button>
            ))}
          <label className="flex items-center gap-2">
            From
            <input
              type="date"
              className="field"
              value={query.from ?? ""}
              onChange={(event) => change({ from: event.target.value || null, when: null })}
            />
          </label>
          <label className="flex items-center gap-2">
            To
            <input
              type="date"
              className="field"
              value={query.to ?? ""}
              onChange={(event) => change({ to: event.target.value || null, when: null })}
            />
          </label>
          <label className="flex min-h-10 cursor-pointer items-center gap-2 pl-2">
            <input
              type="checkbox"
              className="size-4 accent-link"
              checked={query.past}
              // The other list has its own natural order.
              onChange={(event) =>
                change({ past: event.target.checked, when: null, sort: "date", descending: event.target.checked })
              }
            />
            Past events
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {facets.map((facet) => {
            const options = facetOptions(events, query, clock, facet);
            const values = query.selected[facet] ?? [];
            // With one value there is nothing to choose.
            if (options.length < 2 && values.length === 0) return null;
            return (
              <FilterMenu
                key={facet}
                name={facetNames[facet]}
                options={options}
                chosen={values}
                onChange={(next) => select(facet, next)}
              />
            );
          })}
        </div>
      </div>

      {filtered && (
        <div className="flex flex-wrap items-center gap-2">
          {chosen.map(([facet, value]) => (
            <button
              key={`${facet}=${value}`}
              type="button"
              className="chip chip-on max-w-full"
              aria-label={`Remove ${facetNames[facet]}: ${labelOf(facet, value)}`}
              onClick={() => select(facet, query.selected[facet]!.filter((one) => one !== value))}
            >
              <span className="truncate">
                {facetNames[facet]}: {labelOf(facet, value)}
              </span>
              <span aria-hidden>✕</span>
            </button>
          ))}
          <button
            type="button"
            className="min-h-10 cursor-pointer text-link underline"
            onClick={() => change({ ...defaultQuery, size: query.size })}
          >
            Clear all filters
          </button>
        </div>
      )}
    </search>
  );
}
