// Made-up events in place of the files that the refresh writes. Their days count from today.
import { createHash } from "node:crypto";
import type { Page } from "@playwright/test";
import type { MergedEvent } from "../../src/lib/events/types";

export const day = (from: number) => new Date(Date.now() + from * 86_400_000).toISOString().slice(0, 10);

/** An id in the form of a real one. */
export const idOf = (title: string) => `owasp-${createHash("sha256").update(title).digest("hex").slice(0, 12)}`;

export function event(title: string, rest: Partial<MergedEvent> = {}): MergedEvent {
  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  return {
    id: idOf(title),
    kind: "meetup",
    title,
    description: null,
    startsAt: day(40),
    endsAt: null,
    timezone: null,
    format: "unknown",
    city: null,
    country: null,
    venue: null,
    topics: null,
    language: null,
    organizer: null,
    provider: null,
    price: "unknown",
    url: `https://example.com/${slug}`,
    sourceId: "owasp",
    alsoIn: [],
    ...rest,
  };
}

export const upcoming = [
  event("Rust evening", { startsAt: day(3), city: "Niš", country: "RS", format: "in-person", topics: ["software"], language: "sr", price: "free", organizer: "Rustaceans", provider: "Meetup" }),
  event("Model builders", { startsAt: day(12), format: "online", topics: ["ai"], language: "en", price: "paid", organizer: "AI Guild", provider: "Luma", sourceId: "dev-events" }),
  event("Cloud summit", { kind: "conference", startsAt: day(50), endsAt: day(52), city: "Berlin", country: "DE", format: "hybrid", topics: ["cloud", "ai"], language: "en", price: "paid", organizer: "Ops Ltd", sourceId: "confs-tech", alsoIn: ["developers-events"] }),
  event("Security days", { kind: "conference", startsAt: day(90), city: "Tokyo", country: "JP", format: "in-person", topics: ["security"] }),
  event("Cooking class", { topics: [] }),
];

export const past = [event("Old talk", { startsAt: day(-30), city: "Niš", country: "RS" })];

/** Answers for the two files, instead of what the build holds. */
export async function serveEvents(page: Page, events = upcoming, over = past) {
  const file = (list: MergedEvent[]) => ({ json: { readAt: new Date().toISOString(), events: list } });
  await page.route("**/data/events.json", (route) => route.fulfill(file(events)));
  await page.route("**/data/past.json", (route) => route.fulfill(file(over)));
}

/** Answers for the file of the details. */
export async function serveDetails(page: Page, events: Record<string, unknown>) {
  await page.route("**/data/details.json", (route) => route.fulfill({ json: { readAt: new Date().toISOString(), events } }));
}
