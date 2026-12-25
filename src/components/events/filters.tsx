"use client";

import { useRef, useState } from "react";
import { countryName, labelOf } from "@/lib/events/labels";
import { facetOptions, regionCountries, written, type Clock } from "@/lib/events/list";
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
  provider: "Event page on",
  source: "Source",
};

const kinds = [
  [null, "All"],
  ["meetup", "Meetups"],
  ["conference", "Conferences"],
] as const;
const places = [
  ["online", "Online or hybrid"],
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
  /** `replace` keeps one entry in the history for a whole word or day. */
  change: (next: Partial<Query>, replace?: boolean) => void;
}) {
  const [shown, setShown] = useState(false);
  const select = (facet: Facet, values: string[]) => change({ selected: { ...query.selected, [facet]: values } });
  const search = useRef<HTMLInputElement>(null);

  // What is chosen in the part that a narrow screen folds away: a chip for each, so that it is seen.
  const chips = [
    ...facets.flatMap((facet) =>
      (query.selected[facet] ?? []).map((value) => ({
        text: `${facetNames[facet]}: ${labelOf(facet, value)}`,
        remove: () => select(facet, query.selected[facet]!.filter((one) => one !== value)),
      })),
    ),
    ...(query.where
      ? [{ text: `Where: ${places.find(([where]) => where === query.where)![1]}`, remove: () => change({ where: null }) }]
      : []),
    ...(query.when
      ? [{ text: `When: ${periods.find(([when]) => when === query.when)![1]}`, remove: () => change({ when: null }) }]
      : []),
    ...(query.from ? [{ text: `From: ${written(query.from)}`, remove: () => change({ from: null }) }] : []),
    ...(query.to ? [{ text: `To: ${written(query.to)}`, remove: () => change({ to: null }) }] : []),
    ...(query.past ? [{ text: "Past events", remove: () => showPast(false) }] : []),
  ];
  // The other list has its own natural order.
  function showPast(past: boolean) {
    change({ past, when: null, sort: "date", descending: past });
  }
  const filtered = chips.length > 0 || query.kind || query.text;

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
          ref={search}
          type="search"
          className="field min-w-0 flex-1 basis-64"
          aria-label="Search events"
          placeholder="Search title, organizer, city…"
          maxLength={100}
          value={query.text}
          onChange={(event) => change({ text: event.target.value }, query.text !== "")}
        />
        <button
          type="button"
          className="btn lg:hidden"
          aria-expanded={shown}
          aria-controls="filters"
          onClick={() => setShown(!shown)}
        >
          Filters{chips.length > 0 && ` (${chips.length})`}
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
              onChange={(event) => change({ from: event.target.value || null, when: null }, query.from !== null)}
            />
          </label>
          <label className="flex items-center gap-2">
            To
            <input
              type="date"
              className="field"
              value={query.to ?? ""}
              onChange={(event) => change({ to: event.target.value || null, when: null }, query.to !== null)}
            />
          </label>
          <label className="flex min-h-10 cursor-pointer items-center gap-2 pl-2">
            <input
              type="checkbox"
              className="size-4 accent-link"
              checked={query.past}
              onChange={(event) => showPast(event.target.checked)}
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
          {chips.map(({ text, remove }) => (
            <button
              key={text}
              type="button"
              data-chip
              className="chip chip-on max-w-full"
              aria-label={`Remove ${text}`}
              onClick={(event) => {
                // The chip goes, so the focus moves on: to the next one, else to the search.
                const next = event.currentTarget.nextElementSibling;
                if (next instanceof HTMLElement && next.hasAttribute("data-chip")) next.focus();
                else search.current?.focus();
                remove();
              }}
            >
              <span className="truncate">{text}</span>
              <span aria-hidden>✕</span>
            </button>
          ))}
          <button
            type="button"
            className="min-h-10 cursor-pointer text-link underline"
            onClick={() => {
              search.current?.focus();
              change({ ...defaultQuery, size: query.size });
            }}
          >
            Clear all filters
          </button>
        </div>
      )}

      {query.where === "region" && (
        <p className="text-sm text-muted">
          Serbia &amp; region is {regionCountries.map(countryName).join(", ")}. Events without a country, such as most
          online ones, are not included.
        </p>
      )}
    </search>
  );
}
