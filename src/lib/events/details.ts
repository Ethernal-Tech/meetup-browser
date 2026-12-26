// What the panel of one event shows beyond its row.
import { priceNames } from "./labels";
import type { Detail, MergedEvent } from "./types";

/** Whether there is more to say of an event than its row does. */
export const hasDetails = ({ details, description, organizer, venue }: MergedEvent) =>
  Boolean(details || description || organizer || venue);

/** "Free" or "Paid", never an amount: one that a page states can be long outdated. The source wins. */
export function priceText({ price }: MergedEvent, detail?: Detail): string | null {
  const kind = price === "unknown" ? detail?.price?.kind : price;
  return kind ? priceNames[kind] : null;
}

const fieldsOf = (value: unknown): Record<string, unknown> =>
  typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};

/**
 * The entry of one event among those of `details.json`. They hold words of strangers' pages, so any
 * part may have another shape, and what has one is left out.
 */
export function detailOf(events: object, id: string): Detail {
  const entry = fieldsOf(Object.hasOwn(events, id) ? fieldsOf(events)[id] : null);
  const { description } = entry;
  const { kind } = fieldsOf(entry.price);
  return {
    ...(typeof description === "string" && description.trim() && { description }),
    ...((kind === "free" || kind === "paid") && { price: { kind } }),
  };
}
