"use client";

// The conversations with the AI, one to a tab, which live as long as the page is open. Each sends one
// question at a time and puts what the answer chose into the list.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { askChat, type Reply } from "@/lib/ai/chat";
import type { NoAnswer } from "@/lib/ai/gemini";
import { currentKey, forgetKey, useKey } from "@/lib/ai/key";
import { everydayModel, type ChatModel } from "@/lib/ai/models";
import { currentProfile } from "@/lib/profile";
import { currentSaved, savedIds } from "@/lib/saved";
import { idsOf, type Clock } from "@/lib/events/list";
import { clearedQuery, toSearch, type Query } from "@/lib/events/query";
import type { MergedEvent } from "@/lib/events/types";

/** What can go with a question. */
export interface Extra {
  about?: string;
  audio?: { data: string; mime: string };
}

interface Asked {
  asked: string;
  extra?: Extra;
}

export interface Failure {
  reason: NoAnswer;
  detail: string;
}

/** A question and what came of it. Without either, the answer is awaited. */
export interface Turn extends Asked {
  id: number;
  /** The model that was asked. */
  model: ChatModel;
  /** When it was sent, in milliseconds. */
  since: number;
  /** The address of the list as the answer left it, when the answer changed the list. */
  shows?: string;
  reply?: Reply;
  failed?: Failure;
}

export const waiting = (turn: Turn) => !turn.reply && !turn.failed;

interface Conversation {
  id: number;
  turns: readonly Turn[];
  /** A question that waits for a key. */
  pending: Asked | null;
  draft: string;
  /** The event that the next questions are about. */
  about: { id: string; title: string } | null;
  /** When an answer came that was not looked at, as a count of such answers; else 0. */
  unseen: number;
  /** One for a conversation. */
  mark: string | null;
}

const started = (id: number): Conversation => ({
  id,
  turns: [],
  pending: null,
  draft: "",
  about: null,
  unseen: 0,
  mark: null,
});

/** The words of a question. A spoken one has none of its own: they are what the answer says was heard. */
export const wordsOf = ({ asked, reply }: { asked: string; reply?: Reply }) =>
  asked || (reply ? reply.heard?.trim() || "Voice message (words not returned)" : "Voice message");

/** Whether the words of a question are what the answer says was heard. */
export const wasHeard = ({ asked, reply }: { asked: string; reply?: Reply }) => !asked && !!reply?.heard?.trim();

/** What went with a question, without its recording, which is not kept longer than it is needed. */
const unrecorded = (extra?: Extra) => extra && { ...extra, audio: undefined };

export type Chat = ReturnType<typeof useChat>;

/** The address of the list alone: the open panel of an event changes nothing in it. */
const listed = (query: Query) => toSearch({ ...query, open: null });

export function useChat(list: {
  /** All upcoming events, or `null` until they are loaded. */
  events: readonly MergedEvent[] | null;
  clock: Clock | null;
  query: Query;
  change: (next: Partial<Query>) => void;
}) {
  const key = useKey();
  /** The tabs, and the one that is shown. In memory alone, as the key is. */
  const [state, setState] = useState(() => ({
    tabs: [started(1)] as readonly Conversation[],
    active: 1,
    /** The count of the last answer that came and was not looked at. */
    newest: 0,
  }));
  const [isOpen, setOpen] = useState(false);
  /** Whether "About you" is open, and what is typed there and not saved. */
  const [aboutOpen, setAboutOpen] = useState(false);
  const [aboutDraft, setAboutDraft] = useState<string | null>(null);
  /** In memory alone, as the conversations are. */
  const [model, setModel] = useState<ChatModel>(everydayModel);
  /** How often the button of an event was pressed. */
  const [presses, setPresses] = useState(0);

  // The tabs as they are now, also before the page has shown them.
  const kept = useRef(state);
  /** The requests that are under way, by their tab. */
  const running = useRef(new Map<number, AbortController>());
  const lastId = useRef(0);
  const lastTab = useRef(1);
  const arrivals = useRef(0);
  // An answer comes late, and builds on what the list shows then.
  const now = useRef({ ...list, isOpen, model });
  useLayoutEffect(() => {
    now.current = { ...list, isOpen, model };
  });

  function keep(next: typeof state) {
    kept.current = next;
    setState(next);
  }

  const tabOf = (id: number) => kept.current.tabs.find((tab) => tab.id === id)!;
  const activeTab = () => tabOf(kept.current.active);

  /** Changes one tab. A tab that is closed stays closed. */
  function edit(id: number, next: Partial<Conversation>) {
    keep({ ...kept.current, tabs: kept.current.tabs.map((tab) => (tab.id === id ? { ...tab, ...next } : tab)) });
  }

  /** Whether the waiting question is the one that stands last, refused with the old key. */
  const refused = ({ turns, pending }: Conversation) =>
    turns.at(-1)?.failed?.reason === "key" && turns.at(-1)!.asked === pending?.asked;

  /** Stops the request of a tab. What it was for is left to the caller. */
  function drop(id: number) {
    running.current.get(id)?.abort();
    running.current.delete(id);
  }

  useEffect(() => {
    const requests = running.current;
    return () => {
      requests.forEach((one) => one.abort());
      requests.clear();
    };
  }, []);

  /**
   * Puts what an answer chose into the list, with one change, so that Back undoes it. Returns what
   * the address then holds, or nothing when the list did not change.
   */
  function apply({ filters, picks }: Reply): string | undefined {
    if (!filters && picks.length === 0) return;
    const { query, change } = now.current;
    const cleared = clearedQuery(query);
    const next: Query =
      picks.length > 0
        ? { ...cleared, sort: "date", descending: false, pick: picks.map(({ id }) => id) }
        : { ...cleared, ...filters };
    // When the list shows this already, there is nothing to go back to, and an event that is open stays.
    if (toSearch({ ...next, page: query.page }) === listed(query)) return;
    change(next);
    return toSearch(next);
  }

  async function ask(tab: number, key: string, { asked, extra }: Asked) {
    const { events, clock, query, model } = now.current;
    if (!events || !clock) return;
    const stop = new AbortController();
    running.current.set(tab, stop);
    const { turns, mark: marked } = tabOf(tab);
    const mark = marked ?? crypto.randomUUID();
    // What had no answer is no part of the conversation.
    const history = turns.flatMap((turn) =>
      turn.reply
        ? [{ asked: wordsOf(turn), heard: wasHeard(turn), answered: turn.reply.record }]
        : [],
    );
    const id = ++lastId.current;
    // Only the last question can be asked again, so no earlier one needs its recording.
    const earlier = turns.map((turn) => ({ ...turn, extra: unrecorded(turn.extra) }));
    edit(tab, { mark, pending: null, unseen: 0, turns: [...earlier, { id, model, asked, extra, since: Date.now() }] });

    // By the id that an event has now, not by an older one that its star keeps.
    const stars = new Set(savedIds(currentSaved()));
    const saved = events.filter((event) => idsOf(event).some((id) => stars.has(id))).map((event) => event.id);

    const answer = await askChat({
      key,
      model,
      question: asked,
      events,
      clock,
      // Filters do not apply to a view, so none of them is on.
      query: query.pick.length > 0 || query.saved ? clearedQuery(query) : query,
      saved,
      history,
      // The saved one, as it is now: not what is typed and not saved.
      profile: currentProfile(),
      mark,
      shown: query.pick.flatMap((picked) => events.find((event) => idsOf(event).includes(picked))?.id ?? []),
      about: extra?.about,
      audio: extra?.audio,
      signal: stop.signal,
    });
    // It was stopped, or the tab that it belongs to is closed.
    if (running.current.get(tab) !== stop) return;
    running.current.delete(tab);

    const outcome: Partial<Turn> = answer.ok
      ? { reply: answer.reply, shows: apply(answer.reply), extra: unrecorded(extra) }
      : { failed: { reason: answer.reason, detail: answer.detail } };
    const unkeyed = !answer.ok && answer.reason === "key";
    // Not a key that was saved since the request went out.
    if (unkeyed && currentKey() === key) forgetKey();
    const unseen = !now.current.isOpen || kept.current.active !== tab ? ++arrivals.current : 0;
    if (unseen) keep({ ...kept.current, newest: unseen });
    edit(tab, {
      turns: tabOf(tab).turns.map((turn) => (turn.id === id ? { ...turn, ...outcome } : turn)),
      pending: unkeyed && !currentKey() ? { asked, extra } : null,
      unseen,
    });
  }

  function open() {
    setOpen(true);
    edit(kept.current.active, { unseen: 0 });
  }

  /** Sends a question of a tab with what it was asked with, and nothing added. */
  function dispatch(tab: number, question: string, extra?: Extra): boolean {
    const asked = question.trim();
    if ((!asked && !extra?.audio) || running.current.has(tab) || !now.current.events) return false;
    open();
    const key = currentKey();
    if (key) void ask(tab, key, { asked, extra });
    else edit(tab, { pending: { asked, extra } });
    return true;
  }

  /** `false` when the question is not taken, so that its field keeps it. */
  const send = (question: string, extra?: Extra, tab = kept.current.active) => {
    const found = kept.current.tabs.find((one) => one.id === tab);
    return !!found && dispatch(tab, question, found.about ? { about: found.about.id, ...extra } : extra);
  };

  function stop(tab: number) {
    if (!running.current.has(tab)) return;
    drop(tab);
    const stopped: Failure = { reason: "failed", detail: "stopped" };
    edit(tab, { turns: tabOf(tab).turns.map((turn) => (waiting(turn) ? { ...turn, failed: stopped } : turn)) });
  }

  function select(id: number) {
    keep({ ...kept.current, active: id });
    edit(id, { unseen: 0 });
  }

  const current = state.tabs.find((tab) => tab.id === state.active)!;
  const { turns, pending } = current;
  const busy = turns.some(waiting);
  const titleOf = (tab: Conversation) =>
    tab.turns[0] ? wordsOf(tab.turns[0]) : tab.pending ? wordsOf(tab.pending) : `Conversation ${tab.id}`;
  const failedLast = (tab: Conversation) => !!tab.turns.at(-1)?.failed;
  /** The last answer that came and was not looked at. */
  const latest = state.tabs.filter((tab) => tab.unseen).sort((a, b) => b.unseen - a.unseen)[0];
  return {
    key,
    /** Whether an answer is awaited here, so that no other question can be sent. */
    busy,
    /** What the address says of the list now. */
    address: listed(list.query),
    /** Whether this question, refused with the old key, goes out when a new one is saved. */
    resends: (turn: Turn) => turn === turns.at(-1) && refused(current),
    tabs: state.tabs.map((tab) => ({
      id: tab.id,
      title: titleOf(tab),
      busy: tab.turns.some(waiting),
      unseen: tab.unseen > 0,
      failed: failedLast(tab),
    })),
    // Only the newest arrival is news: an older one is not told again when that is looked at or closed.
    news:
      latest && latest.unseen === state.newest
        ? { id: latest.id, title: titleOf(latest), failed: failedLast(latest) }
        : null,
    /** Whether a conversation has an answer, or waits for one, that may repeat what was sent. */
    answers: state.tabs.some((tab) => tab.turns.some((turn) => turn.reply || waiting(turn))),
    active: state.active,
    select,
    /** Closes a tab, and with it what it waits for. The last one stays. */
    closeTab(id: number) {
      const { tabs, active } = kept.current;
      if (tabs.length < 2) return;
      drop(id);
      const at = tabs.findIndex((tab) => tab.id === id);
      const rest = tabs.filter((tab) => tab.id !== id);
      keep({ ...kept.current, tabs: rest, active });
      if (active === id) select(rest[Math.min(at, rest.length - 1)]!.id);
    },
    turns,
    pending,
    /** A question that waits for the key and is not in the log yet. */
    unsent: refused(current) ? null : pending,
    isOpen,
    draft: current.draft,
    setDraft: (draft: string) => edit(kept.current.active, { draft }),
    aboutOpen,
    toggleAbout: () => setAboutOpen((open) => !open),
    aboutDraft,
    setAboutDraft,
    model,
    setModel,
    send,
    about: current.about,
    presses,
    /** Opens the panel about one event. Nothing is sent by this. */
    askAbout({ id, title }: MergedEvent) {
      edit(kept.current.active, { about: { id, title } });
      setPresses((count) => count + 1);
      open();
    },
    dropAbout() {
      const { id, pending: waits } = activeTab();
      // A question that still waits for the key goes without the event too.
      edit(id, { about: null, pending: waits && { ...waits, extra: { ...waits.extra, about: undefined } } });
    },
    stop: () => stop(kept.current.active),
    open,
    close: () => setOpen(false),
    /** Sends the questions that waited for the key, each in its tab. */
    keySaved() {
      for (const tab of kept.current.tabs) {
        const { id, pending: waits, turns } = tab;
        if (!waits) continue;
        // What the old key was refused for is asked again, not a second time beside it.
        if (refused(tab)) edit(id, { turns: turns.slice(0, -1) });
        dispatch(id, waits.asked, waits.extra);
      }
    },
    /** Asks a question again that had no answer. Only the visitor does this. */
    again(turn: Turn) {
      const { id, turns } = activeTab();
      if (running.current.has(id)) return;
      edit(id, { turns: turns.filter((one) => one.id !== turn.id) });
      dispatch(id, turn.asked, turn.extra);
    },
    /** A tab of its own, or the one that is shown while nothing is in it. */
    newConversation() {
      const { turns, pending, draft, about } = activeTab();
      if (turns.length === 0 && !pending && !draft && !about) return;
      const id = ++lastTab.current;
      keep({ ...kept.current, tabs: [...kept.current.tabs, started(id)], active: id });
    },
    removeKey() {
      for (const { id } of kept.current.tabs) {
        stop(id);
        edit(id, { pending: null });
      }
      forgetKey();
    },
    /** What the chat is doing, for where the panel is not. */
    status: state.tabs.some((tab) => tab.turns.some(waiting))
      ? "Thinking…"
      : latest
        ? failedLast(latest)
          ? "No answer"
          : "Answer ready"
        : null,
  };
}
