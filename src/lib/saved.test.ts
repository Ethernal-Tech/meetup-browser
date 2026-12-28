import { afterEach, expect, test, vi } from "vitest";
import { listOf } from "./events/list";
import { defaultQuery } from "./events/query";
import type { MergedEvent } from "./events/types";

const name = "meetup-saved";
const clock = { today: "2026-12-25", zone: "UTC" };

const event = (id: string, rest: Partial<MergedEvent> = {}) =>
  ({ id, title: id, startsAt: "2027-01-10", endsAt: null, alsoIn: [], sourceId: "owasp", ...rest }) as MergedEvent;

function fakeStorage(stored?: string) {
  const held = new Map<string, string>(stored === undefined ? [] : [[name, stored]]);
  return {
    held,
    getItem: (key: string) => held.get(key) ?? null,
    setItem: (key: string, value: string) => void held.set(key, value),
    removeItem: (key: string) => void held.delete(key),
  };
}

const refuse = (): never => {
  throw new Error("blocked");
};

async function load(storage: object) {
  vi.resetModules();
  vi.stubGlobal("localStorage", storage);
  return import("./saved");
}

afterEach(() => {
  vi.unstubAllGlobals();
});

test("a broken saved list does no harm", async () => {
  for (const stored of ["{", "7", '"a"', '{"a":1}', "[1,null,[],[2],[{}]]"]) {
    const { currentSaved } = await load(fakeStorage(stored));
    expect(currentSaved(), stored).toEqual([]);
  }

  const many = Array.from({ length: 500 }, (_, i) => [`e${i}`]);
  const storage = fakeStorage(JSON.stringify(many));
  const full = await load(storage);
  expect(full.currentSaved()).toHaveLength(200);
  // Refused, unless entries that are in neither file make room.
  expect(full.toggleSaved(event("new"))).toBe("full");
  expect(full.toggleSaved(event("new"), new Set(many.flat()))).toBe("full");
  expect(full.toggleSaved(event("new"), new Set(["e1", "new"]))).toBe("saved");
  expect(full.currentSaved()).toEqual([["e1"], ["new"]]);
  expect(JSON.parse(storage.held.get(name)!)).toEqual([["e1"], ["new"]]);

  const blocked = await load({ getItem: refuse, setItem: refuse, removeItem: refuse });
  expect(blocked.currentSaved()).toEqual([]);
  expect(blocked.toggleSaved(event("a"))).toBe("unkept");
  // Held for the visit.
  expect(blocked.currentSaved()).toEqual([["a"]]);
});

test("a star follows a merged event", async () => {
  const { currentSaved, savedIds, toggleSaved } = await load(fakeStorage());
  expect(toggleSaved(event("old"))).toBe("saved");
  const merged = event("first", { alsoIds: ["old"] });
  const ids = new Set(savedIds(currentSaved()));
  expect(listOf([merged, event("other")], { ...defaultQuery, saved: true }, clock, ids)).toEqual([merged]);
  expect(toggleSaved(merged)).toBe("removed");
  expect(currentSaved()).toEqual([]);
});
