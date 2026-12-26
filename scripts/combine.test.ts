import { expect, test } from "vitest";
import type { ListedEvent } from "../src/lib/events/types";
import { sourceIds, type SourceId } from "../src/lib/sources/catalog";
import type { Reading } from "../src/lib/sources/gather";
import { combine, type Kept } from "./combine";

const now = new Date("2026-12-25T15:00:00Z");

function event(id: string, startsAt: string, rest: Partial<ListedEvent> = {}): ListedEvent {
  return {
    id,
    kind: "conference",
    title: `Event ${id}`,
    description: null,
    startsAt,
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
    url: `https://example.com/${id}`,
    sourceId: "owasp",
    ...rest,
  };
}

const reading = (...events: ListedEvent[]): Reading => ({ events, problems: [] });

/** Every source gives nothing new, except those named. */
function readings(named: Partial<Record<SourceId, Reading | Error>>) {
  return Object.fromEntries(sourceIds.map((id) => [id, named[id] ?? reading()])) as Record<
    SourceId,
    Reading | Error
  >;
}

const ids = (events: { id: string }[]) => events.map(({ id }) => id);
const kept = (before: Partial<Kept>, named: Partial<Record<SourceId, Reading | Error>>) =>
  combine(before, readings(named), now);

/** Keeps the list of everything from being empty, which is refused. */
const other = event("other", "2027-06-01", { sourceId: "confs-tech" });

test("a new reading takes the place of what a source listed before", () => {
  const result = kept(
    { owasp: [event("a", "2027-01-10"), event("b", "2027-01-11")] },
    { owasp: reading(event("b", "2027-01-12"), event("c", "2027-01-13")) },
  );
  expect(result.upcoming.map(({ id, startsAt }) => [id, startsAt])).toEqual([
    ["b", "2027-01-12"],
    ["c", "2027-01-13"],
  ]);
  expect(ids(result.kept.owasp)).toEqual(["b", "c"]);
  expect(result.notes).toEqual([]);
});

test("a source that fails keeps its events, and the log says so", () => {
  const result = kept(
    { owasp: [event("a", "2027-01-10")] },
    { owasp: new Error("HTTP 500\n::error::"), "confs-tech": reading(other) },
  );
  expect(ids(result.upcoming)).toEqual(["a", "other"]);
  expect(result.notes).toEqual([`owasp: kept the old events: "HTTP 500 ::error::"`]);
});

test("fewer than half of the events to come are not trusted", () => {
  const before = [1, 2, 3, 4].map((n) => event(`e${n}`, `2027-01-0${n}`));
  const result = kept({ owasp: before }, { owasp: reading(before[0]!) });
  expect(ids(result.upcoming)).toEqual(["e1", "e2", "e3", "e4"]);
  expect(result.notes).toEqual(["owasp: kept the old events: it lists 1 to come, before it had 4"]);
});

test("half of the events to come are enough", () => {
  const before = [1, 2, 3, 4].map((n) => event(`e${n}`, `2027-01-0${n}`));
  const result = kept({ owasp: before }, { owasp: reading(before[0]!, before[1]!) });
  expect(ids(result.upcoming)).toEqual(["e1", "e2"]);
});

test("events that have passed since do not count against a new reading", () => {
  const before = [
    event("old1", "2026-12-01"),
    event("old2", "2026-12-02"),
    event("old3", "2026-12-03"),
    event("a", "2027-01-10"),
  ];
  const result = kept({ owasp: before }, { owasp: reading(event("b", "2027-01-11")) });
  expect(ids(result.upcoming)).toEqual(["b"]);
  expect(result.notes).toEqual([]);
});

test("an event that has ended stays for twelve months, also when it is no longer listed", () => {
  const result = kept(
    {
      owasp: [
        event("too-old", "2025-12-24"),
        event("a-year", "2025-12-25"),
        event("yesterday", "2026-12-24"),
        event("gone", "2027-01-05"),
      ],
    },
    { owasp: reading(event("new", "2027-01-10"), event("listed-old", "2025-01-01")) },
  );
  expect(ids(result.past)).toEqual(["a-year", "yesterday"]);
  expect(ids(result.upcoming)).toEqual(["new"]);
});

test("an event that lasts until today is still to come", () => {
  const result = kept(
    {},
    { owasp: reading(event("a", "2026-12-23", { endsAt: "2026-12-25" })) },
  );
  expect(ids(result.upcoming)).toEqual(["a"]);
  expect(result.past).toEqual([]);
});

test("an ended event that is listed again under another id is not doubled", () => {
  const before = event("a", "2026-12-01", { title: "Summit", url: "https://example.com/summit" });
  const result = kept(
    { owasp: [before] },
    { owasp: reading({ ...before, id: "b" }, event("c", "2027-01-10")) },
  );
  expect(ids(result.past)).toEqual(["b"]);
});

test("the same event of two sources is listed once", () => {
  const url = "https://example.com/summit";
  const result = kept(
    {},
    {
      owasp: reading(event("a", "2027-01-10", { url })),
      "confs-tech": reading(event("b", "2027-01-10", { url, sourceId: "confs-tech" })),
    },
  );
  expect(ids(result.upcoming)).toEqual(["a"]);
  expect(result.upcoming[0]!.alsoIn).toEqual(["confs-tech"]);
  // Each source keeps its own, so that the next reading can be compared with it.
  expect(ids(result.kept["confs-tech"])).toEqual(["b"]);
});

test("a source that was read only in part loses nothing, and the log says so", () => {
  const before = [1, 2, 3].map((n) => event(`e${n}`, `2027-01-0${n}`));
  const result = kept(
    { owasp: before },
    { owasp: { ...reading(before[0]!, before[1]!, event("new", "2027-01-09")), partial: true } },
  );
  expect(ids(result.upcoming)).toEqual(["e1", "e2", "e3", "new"]);
  expect(result.notes).toEqual(["owasp: read only in part, so nothing was dropped"]);
});

test("an event that has started stays, also when it is no longer listed", () => {
  const running = event("running", "2026-12-24", { endsAt: "2026-12-26" });
  const today = event("today", "2026-12-25");
  const tomorrow = event("tomorrow", "2026-12-26");
  const result = kept({ owasp: [running, today, tomorrow] }, { owasp: reading(event("b", "2027-01-11")) });
  expect(ids(result.upcoming)).toEqual(["running", "today", "b"]);
});

test("an event of the day of the night run has started", () => {
  const night = new Date("2026-12-25T03:23:00Z");
  const before = [event("a", "2026-12-25")];
  const result = combine({ owasp: before }, readings({ owasp: reading(event("b", "2027-01-11")) }), night);
  expect(ids(result.upcoming)).toEqual(["a", "b"]);
});

test("an event of more than a month goes as soon as its source drops it", () => {
  const month = event("month", "2026-12-01", { endsAt: "2027-01-01" });
  const endless = event("spam", "2026-12-01", { endsAt: "2099-01-01" });
  const result = kept({ owasp: [month, endless] }, { owasp: reading(event("b", "2027-01-11")) });
  expect(ids(result.upcoming)).toEqual(["month", "b"]);
});

test("a day is over only when it is over everywhere", () => {
  const events = reading(event("a", "2026-12-24"), event("b", "2027-01-11"));
  const early = combine({}, readings({ owasp: events }), new Date("2026-12-25T03:23:00Z"));
  expect(ids(early.upcoming)).toEqual(["a", "b"]);
  expect(ids(kept({}, { owasp: events }).past)).toEqual(["a"]);
});

test("the earlier of two hours comes first, in whatever zone it is written", () => {
  const result = kept(
    {},
    {
      owasp: reading(
        event("later", "2027-03-10T08:30:00Z"),
        event("sooner", "2027-03-10T09:00:00+01:00"),
        event("day", "2027-03-10"),
      ),
    },
  );
  expect(ids(result.upcoming)).toEqual(["day", "sooner", "later"]);
});

test("a list with nothing to come is refused, so that the old one stays", () => {
  expect(() => kept({}, { "confs-tech": reading(event("a", "2026-01-01")) })).toThrow("no event to come");
});

test("when no source can be read the run fails and says why", () => {
  const down = Object.fromEntries(sourceIds.map((id) => [id, new Error("HTTP 500")]));
  expect(() => kept({ owasp: [event("a", "2027-01-10")] }, down)).toThrow(
    /No source could be read[\s\S]*owasp: kept the old events: "HTTP 500"/,
  );
});

const ours = (id: string, startsAt: string, rest: Partial<ListedEvent> = {}) =>
  event(id, startsAt, { sourceId: "local", ...rest });

test("our list is the truth: what is not in it any more is gone", () => {
  const before = [ours("gone", "2027-01-10"), ours("over", "2026-12-01"), ours("a", "2027-01-11"), ours("b", "2027-01-12")];
  const result = kept({ local: before }, { local: reading(before[2]!), "confs-tech": reading(other) });
  expect(ids(result.kept.local)).toEqual(["a"]);
  expect(result.notes).toEqual([]);
});

test("an emptied list keeps no old entry", () => {
  const result = kept({ local: [ours("a", "2027-01-11")] }, { "confs-tech": reading(other) });
  expect(result.kept.local).toEqual([]);
  expect(ids(result.upcoming)).toEqual(["other"]);
});

test("a list that cannot be read keeps the old entries", () => {
  const result = kept(
    { local: [ours("a", "2027-01-11")] },
    { local: new Error("bad file"), "confs-tech": reading(other) },
  );
  expect(ids(result.kept.local)).toEqual(["a"]);
  expect(result.notes).toEqual([`local: kept the old events: "bad file"`]);
});

test("our list alone is not a refresh", () => {
  const failed = Object.fromEntries(
    sourceIds.filter((id) => id !== "local").map((id) => [id, new Error("HTTP 500")]),
  );
  expect(() => kept({}, { ...failed, local: reading(ours("a", "2027-01-11")) })).toThrow(
    "No source could be read",
  );
});

test("our own word counts first", () => {
  const same = { title: "Belgrade Summit", city: "Belgrade", country: "RS" };
  const result = kept(
    {},
    {
      "confs-tech": reading(event("theirs", "2027-01-10", { ...same, sourceId: "confs-tech" })),
      local: reading(ours("mine", "2027-01-10", same)),
    },
  );
  expect(result.upcoming.map(({ id, url, alsoIn }) => [id, url, alsoIn])).toEqual([
    ["mine", "https://example.com/mine", ["confs-tech"]],
  ]);
});

test("an entry of our list without an end is one day, whatever another source says", () => {
  const same = { title: "Belgrade Summit", city: "Belgrade", country: "RS" };
  const result = kept(
    {},
    {
      "confs-tech": reading(event("theirs", "2027-01-10", { ...same, sourceId: "confs-tech", endsAt: "2027-12-31" })),
      local: reading(ours("mine", "2027-01-10", same)),
    },
  );
  expect(result.upcoming.map(({ id, endsAt, alsoIn }) => [id, endsAt, alsoIn])).toEqual([
    ["mine", null, ["confs-tech"]],
  ]);
});
