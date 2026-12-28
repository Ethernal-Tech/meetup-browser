"use client";

import { calendarOf } from "@/lib/events/calendar";
import type { MergedEvent } from "@/lib/events/types";

/** Downloads the events as one file, built here from the data alone. */
export function CalendarButton({ events, label }: { events: readonly MergedEvent[]; label: string }) {
  function download() {
    const file = new Blob([calendarOf(events, new Date())], { type: "text/calendar;charset=utf-8" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(file);
    link.download = "meetup-browser.ics";
    link.click();
    // The browser reads the file after the click.
    setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
  }
  return (
    <button type="button" className="chip" onClick={download}>
      {label}
    </button>
  );
}
