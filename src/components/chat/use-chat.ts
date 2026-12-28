"use client";

// The conversation with the AI, which lives as long as the page is open. It sends one question at a
// time and puts what the answer chose into the list.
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

/** The words of a question. A spoken one has none of its own: they are what the answer says was heard. */
export const wordsOf = ({ asked, reply }: { asked: string; reply?: Reply }) =>
  asked || (reply ? reply.heard?.trim() || "Voice message (words not returned)" : "Voice message");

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
  const [turns, setTurns] = useState<readonly Turn[]>([]);
  /** A question that waits for a key. */
  const [pending, setPending] = useState<Asked | null>(null);
  const [isOpen, setOpen] = useState(false);
  /** An answer came that was not looked at. */
  const [unseen, setUnseen] = useState(false);
  const [draft, setDraft] = useState("");
  /** Whether "About you" is open, and what is typed there and not saved. */
  const [aboutOpen, setAboutOpen] = useState(false);
  const [aboutDraft, setAboutDraft] = useState<string | null>(null);
  /** In memory alone, as the conversation is. */
  const [model, setModel] = useState<ChatModel>(everydayModel);
  /** The event that the next questions are about: an object of its own for each press of its button. */
  const [about, setAbout] = useState<{ id: string; title: string } | null>(null);

  // The turns as they are now, also before the page has shown them.
  const kept = useRef<readonly Turn[]>([]);
  const running = useRef<AbortController | null>(null);
  /** One for a conversation. */
  const mark = useRef<string | null>(null);
  const lastId = useRef(0);
  // An answer comes late, and builds on what the list shows then.
  const now = useRef({ ...list, isOpen, model });
  useLayoutEffect(() => {
    now.current = { ...list, isOpen, model };
  });

  /** Whether the waiting question is the one that stands last, refused with the old key. */
  const refused = (turn: Turn | undefined) => turn?.failed?.reason === "key" && turn.asked === pending?.asked;

  function keep(next: readonly Turn[]) {
    kept.current = next;
    setTurns(next);
  }

  /** Stops the request. What it was for is left to the caller. */
  function drop() {
    running.current?.abort();
    running.current = null;
  }

  useEffect(
    () => () => {
      running.current?.abort();
      running.current = null;
    },
    [],
  );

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

  async function ask(key: string, { asked, extra }: Asked) {
    const { events, clock, query, model } = now.current;
    if (!events || !clock) return;
    const stop = new AbortController();
    running.current = stop;
    // What had no answer is no part of the conversation.
    const history = kept.current.flatMap((turn) =>
      turn.reply ? [{ asked: wordsOf(turn), answered: turn.reply.record }] : [],
    );
    const id = ++lastId.current;
    // Only the last question can be asked again, so no earlier one needs its recording.
    const earlier = kept.current.map((turn) => ({ ...turn, extra: unrecorded(turn.extra) }));
    keep([...earlier, { id, model, asked, extra, since: Date.now() }]);
    setPending(null);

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
      mark: (mark.current ??= crypto.randomUUID()),
      shown: query.pick.flatMap((picked) => events.find((event) => idsOf(event).includes(picked))?.id ?? []),
      about: extra?.about,
      audio: extra?.audio,
      signal: stop.signal,
    });
    // It was stopped, or the conversation that it belongs to is gone.
    if (running.current !== stop) return;
    running.current = null;

    const outcome: Partial<Turn> = answer.ok
      ? { reply: answer.reply, shows: apply(answer.reply), extra: unrecorded(extra) }
      : { failed: { reason: answer.reason, detail: answer.detail } };
    keep(kept.current.map((turn) => (turn.id === id ? { ...turn, ...outcome } : turn)));
    if (!answer.ok && answer.reason === "key") {
      forgetKey();
      setPending({ asked, extra });
    }
    if (!now.current.isOpen) setUnseen(true);
  }

  function open() {
    setOpen(true);
    setUnseen(false);
  }

  /** Sends a question with what it was asked with, and nothing added. */
  function dispatch(question: string, extra?: Extra): boolean {
    const asked = question.trim();
    if ((!asked && !extra?.audio) || running.current || !now.current.events) return false;
    open();
    const key = currentKey();
    if (key) void ask(key, { asked, extra });
    else setPending({ asked, extra });
    return true;
  }

  /** `false` when the question is not taken, so that its field keeps it. */
  const send = (question: string, extra?: Extra) =>
    dispatch(question, about ? { about: about.id, ...extra } : extra);

  function stop() {
    if (!running.current) return;
    drop();
    const stopped: Failure = { reason: "failed", detail: "stopped" };
    keep(kept.current.map((turn) => (waiting(turn) ? { ...turn, failed: stopped } : turn)));
  }

  const busy = turns.some(waiting);
  return {
    key,
    /** Whether an answer is awaited, so that no other question can be sent. */
    busy,
    /** What the address says of the list now. */
    address: listed(list.query),
    /** Whether this question, refused with the old key, goes out when a new one is saved. */
    resends: (turn: Turn) => turn === turns.at(-1) && refused(turn),
    turns,
    pending,
    /** A question that waits for the key and is not in the log yet. */
    unsent: refused(turns.at(-1)) ? null : pending,
    isOpen,
    unseen,
    draft,
    setDraft,
    aboutOpen,
    toggleAbout: () => setAboutOpen((open) => !open),
    aboutDraft,
    setAboutDraft,
    model,
    setModel,
    send,
    about,
    /** Opens the panel about one event. Nothing is sent by this. */
    askAbout({ id, title }: MergedEvent) {
      setAbout({ id, title });
      open();
    },
    dropAbout() {
      setAbout(null);
      // A question that still waits for the key goes without the event too.
      setPending((waits) => waits && { ...waits, extra: { ...waits.extra, about: undefined } });
    },
    stop,
    open,
    close: () => setOpen(false),
    /** Sends the question that waited for the key. */
    keySaved() {
      if (!pending) return;
      // What the old key was refused for is asked again, not a second time beside it.
      if (refused(kept.current.at(-1))) keep(kept.current.slice(0, -1));
      dispatch(pending.asked, pending.extra);
    },
    /** Asks a question again that had no answer. Only the visitor does this. */
    again(turn: Turn) {
      if (running.current) return;
      keep(kept.current.filter(({ id }) => id !== turn.id));
      dispatch(turn.asked, turn.extra);
    },
    newConversation() {
      drop();
      keep([]);
      mark.current = null;
      setAbout(null);
      setPending(null);
      setDraft("");
      setUnseen(false);
    },
    removeKey() {
      stop();
      setPending(null);
      forgetKey();
    },
    /** What the chat is doing, for where the panel is not. */
    status: busy
      ? "Thinking…"
      : unseen
        ? turns.at(-1)?.failed
          ? "No answer"
          : "Answer ready"
        : null,
  };
}
