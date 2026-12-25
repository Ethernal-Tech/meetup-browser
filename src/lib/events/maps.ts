import { countryName } from "./labels";
import type { MergedEvent } from "./types";

/**
 * Where Google Maps shows the place of an event, or `null` when there is no place to show. The words
 * of the place come from a source, so they go in only as the query.
 */
export function mapsUrl({ venue, city, country, format }: MergedEvent): string | null {
  if (format === "online" || (!city && !country)) return null;
  const place = [venue, city, country && countryName(country)].filter(Boolean).join(", ");
  // Half of a pair of characters cannot go into an address.
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place.replace(/\p{Surrogate}/gu, "\uFFFD"))}`;
}
