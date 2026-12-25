// Our own list, which we write by hand: data/local-events.json.
import { gather, keysOf, listOf, type Reading } from "./gather";
import type { EventDraft } from "../events/types";

export function readLocal(json: string): Reading {
  const rows = listOf<Partial<EventDraft> | null>(json);
  const keys = keysOf(rows.map((row) => ({ url: row?.url, name: row?.title, day: row?.startsAt })));
  return gather(
    rows.map((row, i) => row && { row, key: keys[i]! }),
    (found) => {
      if (!found) throw new Error("is no entry");
      // What an entry says of its source or key does not count.
      return { ...found.row, key: found.key, sourceId: "local" } as EventDraft;
    },
  );
}
