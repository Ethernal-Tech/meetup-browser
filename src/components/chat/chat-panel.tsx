"use client";

// The conversation, on the right side of the page or, on a narrow screen, over all of it.
import Link from "next/link";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
  type KeyboardEvent,
  type RefObject,
} from "react";
import { createPortal, flushSync } from "react-dom";
import { MOST_QUESTION } from "@/lib/ai/chat";
import type { MergedEvent } from "@/lib/events/types";
import { Busy } from "./busy";
import { KeyForm } from "./key-form";
import { PickList } from "./pick-list";
import { waiting, type Chat, type Failure, type Turn } from "./use-chat";

/** Why there is no answer. No word of an error of Google is shown. */
function wordsFor({ reason, detail }: Failure, resent: boolean): string {
  if (reason === "key") {
    return resent
      ? "Google refused the key. Copy it again from Google AI Studio and save it; your question is then sent."
      : "Google refused the key.";
  }
  if (reason === "used-up") return "The day's limit of your key is used up. Try again after Google resets it.";
  if (reason === "limit") return "Too many questions in a minute. Wait a little, then ask again.";
  if (reason === "busy") return "Google is busy. Try again in a while.";
  if (reason === "billing") {
    return "Google asks for billing where you are. Turn it on for the project of your key in Google AI Studio.";
  }
  if (detail === "no response") return "No connection to Google. Check your internet connection.";
  if (detail === "timed out") return "Google took too long to answer.";
  if (detail === "stopped") return "Stopped.";
  if (detail.startsWith("HTTP")) return "Google could not answer. Try again later.";
  return "The answer could not be read.";
}

/**
 * How long the answer has been awaited. It moves also where the ring does not turn, and a screen
 * reader is not told of each second.
 */
function Elapsed({ since }: { since: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return (
    <span aria-hidden className="font-normal tabular-nums">
      {Math.max(0, Math.floor((now - since) / 1000))} s
    </span>
  );
}

/** From this width the list beside the panel can be used; below it the panel fills the screen. */
const wide = "(min-width: 64rem)";
function watchWidth(listener: () => void) {
  const media = window.matchMedia(wide);
  media.addEventListener("change", listener);
  return () => media.removeEventListener("change", listener);
}
const isWide = () => window.matchMedia(wide).matches;

interface Props {
  chat: Chat;
  events: readonly MergedEvent[];
  zone: string;
  /** The field under the introduction, where the focus goes back to. */
  field: RefObject<HTMLInputElement | null>;
  /** Puts the focus on the list. */
  showList: () => void;
}

/** The panel when it is open, its tab at the edge when it is folded. */
export function ChatPanel(props: Props) {
  const { chat } = props;
  const tab = useRef<HTMLButtonElement>(null);
  const folded = chat.panel === "folded";

  if (chat.panel === "closed") return null;
  // In the body itself, so that all else can be set aside while it fills the screen.
  return createPortal(
    folded ? (
      <button
        ref={tab}
        type="button"
        autoFocus
        className={`fixed top-1/2 right-0 z-30 flex -translate-y-1/2 cursor-pointer items-center gap-2 border border-r-0 border-ink px-2 py-4 font-semibold [writing-mode:vertical-rl] ${
          chat.status ? "bg-link text-page" : "bg-surface"
        }`}
        onClick={chat.open}
      >
        {chat.status === "Thinking…" && <Busy />}
        AI chat{chat.status && ` · ${chat.status}`}
      </button>
    ) : (
      <Panel {...props} />
    ),
    document.body,
  );
}

function Panel({ chat, events, zone, field, showList }: Props) {
  const { key, turns, unsent } = chat;
  const modal = !useSyncExternalStore(watchWidth, isWide, () => true);
  const panel = useRef<HTMLElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const exchanges = useRef<HTMLDivElement>(null);
  const nextField = useRef<HTMLInputElement>(null);
  const keyField = useRef<HTMLInputElement>(null);

  /** Into the field that is there. On a narrow screen a field would bring up the keyboard over the panel. */
  const focusStart = () => {
    if (isWide()) (nextField.current ?? keyField.current)?.focus();
    else panel.current?.focus();
  };

  // When it opens, and when the form of the key comes or goes.
  const hasKey = key !== null;
  const opened = useRef(false);
  useEffect(() => {
    // Google can refuse a key late: the visitor is not taken away from what they are at by then.
    const at = document.activeElement;
    if (opened.current && at !== document.body && !panel.current!.contains(at)) return;
    opened.current = true;
    focusStart();
  }, [hasKey]);

  // Filling the screen, it sets the page behind it aside.
  useLayoutEffect(() => {
    if (!modal) return;
    const others = [...document.body.children].filter((one) => one !== panel.current && !one.hasAttribute("inert"));
    others.forEach((one) => one.setAttribute("inert", ""));
    // Narrowed while the focus was in the list: Esc works only from inside.
    if (!panel.current!.contains(document.activeElement)) panel.current!.focus();
    const root = document.documentElement.style;
    const before = root.overflow;
    root.overflow = "hidden";
    return () => {
      others.forEach((one) => one.removeAttribute("inert"));
      root.overflow = before;
    };
  }, [modal]);

  // The latest question is at the top, with as much of its answer as there is room for.
  useLayoutEffect(() => {
    const log = exchanges.current!;
    const latest = log.lastElementChild as HTMLElement | null;
    if (latest) scroller.current!.scrollTop = latest.offsetTop - log.offsetTop;
  }, [turns, unsent]);

  const leave = (how: () => void) => {
    flushSync(how);
    field.current?.focus();
  };

  const keys = (event: KeyboardEvent) => {
    if (event.key === "Escape") leave(chat.close);
    if (event.key !== "Tab" || !modal) return;
    // The focus goes round inside.
    const all = [...panel.current!.querySelectorAll<HTMLElement>("a[href], button:not(:disabled), input:not(:disabled)")];
    const [edge, other] = event.shiftKey ? [all[0], all.at(-1)] : [all.at(-1), all[0]];
    if (document.activeElement !== edge && !(event.shiftKey && document.activeElement === panel.current)) return;
    event.preventDefault();
    other?.focus();
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (chat.send(chat.draft)) chat.setDraft("");
  };

  /** What the button was for goes away, so the focus moves on. */
  const then = (act: () => void) => () => {
    flushSync(act);
    focusStart();
  };

  const removeKey = () => {
    then(chat.removeKey)();
    // On a phone it can be below a long answer.
    keyField.current?.form?.scrollIntoView();
  };

  // Only the last answer about the list leads to it.
  const changed = turns.findLast(({ reply }) => reply && (reply.filters || reply.picks.length > 0));
  const applied = turns.findLast(({ shows }) => shows !== undefined);

  const answered = (turn: Turn) => {
    if (waiting(turn)) {
      return (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <p className="flex items-center gap-2 text-lg font-semibold">
            <Busy />
            Thinking…
            <Elapsed since={turn.since} />
          </p>
          <button type="button" className="chip" onClick={then(chat.stop)}>
            Stop
          </button>
          <p className="basis-full text-sm text-muted">An answer can take up to a minute.</p>
        </div>
      );
    }
    if (turn.failed) {
      return (
        <div className="flex flex-col items-start gap-2">
          <p className="border-l-4 border-link pl-3">{wordsFor(turn.failed, chat.resends(turn))}</p>
          {turn === turns.at(-1) && turn.failed.reason !== "key" && (
            <button type="button" className="chip" onClick={then(() => chat.again(turn))}>
              Ask again
            </button>
          )}
        </div>
      );
    }
    const { reply, picks } = turn.reply!;
    return (
      <>
        <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{reply}</p>
        {picks.length > 0 && <PickList picks={picks} events={events} zone={zone} />}
        {/* Only while it is so: after Back, or another choice, the list shows something else. */}
        {turn === applied && turn.shows === chat.address && (
          <p className="text-sm text-muted">
            The list now shows this. The browser&apos;s Back button brings back what was there before.
          </p>
        )}
        {turn === changed && (
          <button
            type="button"
            className="btn self-start lg:hidden"
            onClick={() => {
              flushSync(chat.close);
              showList();
            }}
          >
            Show in the list
          </button>
        )}
      </>
    );
  };

  const asked = (question: string) => (
    <p className="max-w-[90%] self-end border border-line bg-quiet px-3 py-2 whitespace-pre-wrap [overflow-wrap:anywhere]">
      <span className="sr-only">You asked: </span>
      {question}
    </p>
  );

  return (
    <aside
      ref={panel}
      data-chat
      aria-label="Ask AI"
      role={modal ? "dialog" : undefined}
      aria-modal={modal || undefined}
      tabIndex={-1}
      className="fixed inset-0 z-30 flex flex-col bg-surface lg:left-auto lg:w-(--chat-width) lg:border-l lg:border-ink"
      onKeyDown={keys}
    >
      <div className="flex items-center gap-2 border-b border-line px-4 py-2">
        <h2 className="mr-auto text-lg">Ask AI</h2>
        <button
          type="button"
          className="chip"
          // The tab takes the focus.
          onClick={chat.fold}
        >
          Fold
        </button>
        <button type="button" className="chip" onClick={() => leave(chat.close)}>
          Close
        </button>
      </div>

      <div ref={scroller} className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain p-4">
        {turns.length === 0 && !unsent && (
          <p className="text-muted">
            Say what you are after or how you want to grow, such as “AI conferences near Serbia in spring”.
          </p>
        )}
        {/* Always here, so that a screen reader says what is added. */}
        <div ref={exchanges} role="log" aria-label="Conversation" className="flex flex-col gap-4">
          {turns.map((turn) => (
            <div key={turn.id} className="flex flex-col gap-2">
              {asked(turn.asked)}
              {answered(turn)}
            </div>
          ))}
          {unsent && (
            <div className="flex flex-col gap-2">
              {asked(unsent.asked)}
              <p className="text-sm text-muted">It is sent when your key is saved.</p>
            </div>
          )}
        </div>
        {!hasKey && <KeyForm ref={keyField} onSaved={chat.keySaved} />}
      </div>

      <div className="border-t border-line px-4 pt-3 pb-2">
        {hasKey && (
          <form onSubmit={submit}>
            <div className="flex gap-2">
              <input
                ref={nextField}
                type="text"
                className="field min-w-0 flex-1"
                aria-label="Next question"
                placeholder="Ask more…"
                maxLength={MOST_QUESTION}
                value={chat.draft}
                onChange={(event) => chat.setDraft(event.target.value)}
              />
              {/* Only faded: a button that turns `disabled` under the focus drops it, and Esc with it. */}
              <button type="submit" className="btn btn-primary shrink-0 aria-disabled:opacity-40" aria-disabled={chat.busy}>
                Send
              </button>
            </div>
            <p className="mt-2 text-sm text-muted">The AI can be wrong. Check the event&apos;s own page.</p>
          </form>
        )}
        <div className="flex flex-wrap items-center gap-x-4 text-sm">
          <button type="button" className="min-h-10 cursor-pointer text-link underline" onClick={then(chat.newConversation)}>
            New conversation
          </button>
          {hasKey && (
            <button type="button" className="min-h-10 cursor-pointer text-link underline" onClick={removeKey}>
              Remove the key
            </button>
          )}
          <Link className="ml-auto text-link underline" href="/privacy/" target="_blank" rel="noopener">
            Privacy<span className="sr-only"> (opens in a new tab)</span>
          </Link>
        </div>
      </div>
    </aside>
  );
}
