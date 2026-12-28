"use client";

// The conversation, on the right side of the page or, on a narrow screen, over all of it.
import Link from "next/link";
import {
  useEffect,
  useId,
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
import { everydayModel } from "@/lib/ai/models";
import type { MergedEvent } from "@/lib/events/types";
import { useProfile } from "@/lib/profile";
import { CloseIcon } from "../icons";
import { AboutYou } from "./about-you";
import { Busy } from "./busy";
import { KeyForm } from "./key-form";
import { MicButton, RecordingBar } from "./mic-button";
import { ModelSelect } from "./model-select";
import { PickList } from "./pick-list";
import { waiting, wasHeard, wordsOf, type Chat, type Failure, type Turn } from "./use-chat";
import { useRecorder } from "./use-recorder";

/** Why there is no answer. No word of an error of Google is shown. */
function wordsFor({ reason, detail }: Failure, resent: boolean, other: boolean, keyed: boolean): string {
  if (reason === "key") {
    if (resent) return "Google refused the key. Copy it again from Google AI Studio and save it; your question is then sent.";
    // A key that is there now is not the one that was refused, which is forgotten at once.
    return keyed ? "Google refused the key that this question went with." : "Google refused the key.";
  }
  // A key can have none of another model at all, so nothing is said of a day or a minute.
  if (other && (reason === "used-up" || reason === "limit")) return "Google says that a limit of your key is reached.";
  if (reason === "used-up") return "The day's limit of your key is used up. Try again after Google resets it.";
  if (reason === "limit") return "Too many questions in a minute. Wait a little, then ask again.";
  if (reason === "busy") return "Google is busy. Try again in a while.";
  if (other && reason === "billing") {
    return "Google asks for billing. Turn it on for the project of your key in Google AI Studio.";
  }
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
 * Whether no answer may come of the model that was chosen: any failure of another than the default,
 * unless it is about the key or the connection, or the visitor stopped it.
 */
const mayBeTheModel = ({ model, failed }: Turn) =>
  model !== everydayModel &&
  failed!.reason !== "key" &&
  failed!.detail !== "no response" &&
  failed!.detail !== "stopped";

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

/** What can be asked about an event with one press. */
const readyQuestions = ["Who is it for?", "What is similar?", "What else is on near those days?"];

/** The selected tab can stand outside its strip, which scrolls. */
const inSight = (tab: HTMLDivElement | null) => tab?.scrollIntoView({ block: "nearest", inline: "nearest" });

/** What Tab can reach in the panel. */
const reachable = "a[href], button:not(:disabled), input:not(:disabled), textarea:not(:disabled), select:not(:disabled)";

interface Props {
  chat: Chat;
  events: readonly MergedEvent[];
  zone: string;
  /** Whether the events are there, without which no question goes out. */
  ready: boolean;
  /** The floating button, where the focus goes back to. */
  button: RefObject<HTMLButtonElement | null>;
  /** Puts the focus on the list. */
  showList: () => void;
}

/** The panel, while it is open. */
export function ChatPanel(props: Props) {
  if (!props.chat.isOpen) return null;
  // In the body itself, so that all else can be set aside while it fills the screen.
  return createPortal(<Panel {...props} />, document.body);
}

function Panel({ chat, events, zone, ready, button, showList }: Props) {
  const { key, turns, unsent } = chat;
  const modal = !useSyncExternalStore(watchWidth, isWide, () => true);
  const panel = useRef<HTMLElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const exchanges = useRef<HTMLDivElement>(null);
  const questionField = useRef<HTMLTextAreaElement>(null);
  const keyField = useRef<HTMLInputElement>(null);
  const aboutId = useId();
  const tabsId = useId();
  const tabbed = chat.tabs.length > 1;
  const tabId = (id: number) => `${tabsId}-${id}`;
  const recorder = useRecorder((audio, tab) =>
    chat.send("", { audio }, tab)
      ? undefined
      : "The recording was not sent, because another question is waiting for its answer.",
  );
  /** Whether a profile goes with the next question, which is said also while its section is closed. */
  const profiled = useProfile() !== "";

  /**
   * Into the field of the key while there is none, else into that of the question. On a narrow
   * screen a field would bring up the keyboard over the panel.
   */
  const focusStart = () => {
    if (isWide()) (keyField.current ?? questionField.current)?.focus();
    else panel.current?.focus();
  };

  // When it opens, and when the form of the key comes or goes.
  const hasKey = key !== null;
  const opened = useRef(false);
  useEffect(() => {
    // Google can refuse a key late: the visitor is not taken away from what they are at by then.
    const at = document.activeElement;
    if (opened.current && at !== document.body && !panel.current!.contains(at)) return;
    // Nor from a question that is being typed, or from what is typed about the visitor.
    if (opened.current && at === questionField.current && questionField.current?.value) return;
    if (opened.current && at?.closest("[data-about]")) return;
    opened.current = true;
    focusStart();
  }, [hasKey]);

  // No recording without a key, and what was said of a missing one is over when one is there.
  const { cancel: dropRecording, setProblem } = recorder;
  useEffect(() => {
    // A key that went while something was said: the visitor is told what became of it.
    if (dropRecording() && !hasKey) {
      setProblem("The recording was not sent, because Google refused your key. Save a key, then record again.");
    }
  }, [hasKey, dropRecording, setProblem]);
  /** While something is spoken, no other question is pressed: it would hold the recording back. */
  const voicing = recorder.asking || recorder.recording;

  // The buttons of a recording go away with it, and the focus with them.
  const recorded = useRef(false);
  useEffect(() => {
    if (recorded.current && !recorder.recording && document.activeElement === document.body) focusStart();
    recorded.current = recorder.recording;
  }, [recorder.recording]);

  // The button of an event was pressed, also while the panel was open already.
  useEffect(() => {
    if (chat.presses) focusStart();
  }, [chat.presses]);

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

  // "About you" takes its room from the conversation. Where the button that saves the key is then out
  // of view, the conversation scrolls to it, and back when the section closes. It runs after the effect
  // above, also when a first question starts to wait.
  useLayoutEffect(() => {
    const save = keyField.current?.form?.querySelector('button[type="submit"]');
    if (!save || !chat.aboutOpen) return;
    // On a screen that does not hold the whole panel, the conversation stays where it is.
    if (panel.current!.scrollHeight > panel.current!.clientHeight) return;
    const box = scroller.current!;
    const under = save.getBoundingClientRect().bottom - box.getBoundingClientRect().bottom;
    if (under <= 0) return;
    const before = box.scrollTop;
    box.scrollTop += under;
    const set = box.scrollTop;
    // Watched, and not read at the end: by then the taller conversation may have cut the value.
    let moved = false;
    const watch = () => {
      moved ||= box.scrollTop !== set;
    };
    box.addEventListener("scroll", watch);
    return () => {
      box.removeEventListener("scroll", watch);
      // Not once the form is gone, when the conversation stands where its latest question is.
      if (!moved && save.isConnected) box.scrollTop = before;
    };
  }, [chat.aboutOpen, unsent]);

  const leave = (how: () => void) => {
    flushSync(how);
    button.current?.focus();
  };

  const keys = (event: KeyboardEvent) => {
    if (event.key === "Escape") leave(chat.close);
    if (event.key !== "Tab" || !modal) return;
    // The focus goes round inside.
    const all = [...panel.current!.querySelectorAll<HTMLElement>(reachable)];
    const [edge, other] = event.shiftKey ? [all[0], all.at(-1)] : [all.at(-1), all[0]];
    if (document.activeElement !== edge && !(event.shiftKey && document.activeElement === panel.current)) return;
    event.preventDefault();
    other?.focus();
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!chat.send(chat.draft)) return;
    chat.setDraft("");
    recorder.setProblem(null);
    // Without a key, on to what the question waits for.
    if (!hasKey) focusStart();
  };

  /**
   * Enter sends and Shift+Enter makes a new line. Enter makes a new line too while an input method
   * composes a word, and on a phone or tablet, whose keyboard has no Shift+Enter.
   */
  const sendOnEnter = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    // Safari says of the Enter that ends a composition only that its code is 229.
    const composing = event.nativeEvent.isComposing || event.keyCode === 229;
    if (event.key !== "Enter" || event.shiftKey || composing || window.matchMedia("(pointer: coarse)").matches) return;
    event.preventDefault();
    event.currentTarget.form!.requestSubmit();
  };

  const speak = () => {
    if (chat.busy || !ready) return;
    if (hasKey) return void recorder.start(chat.active);
    recorder.setProblem("Save your key first, then press the microphone again.");
    focusStart();
    keyField.current?.form?.scrollIntoView();
  };

  /** What the button was for goes away, so the focus moves on. */
  const then = (act: () => void) => () => {
    flushSync(act);
    focusStart();
  };

  const removeKey = () => {
    // Pressed by the visitor, who needs no word on why a recording is gone.
    recorder.cancel();
    then(chat.removeKey)();
    // On a phone it can be below a long answer.
    keyField.current?.form?.scrollIntoView();
  };

  /** To another conversation. A recording belongs to the one where it began, and is dropped. */
  const move = (how: () => void) => {
    recorder.cancel();
    recorder.setProblem(null);
    flushSync(how);
  };
  const focusTab = () => panel.current!.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')?.focus();

  /** Closes one conversation. A recording belongs to the shown one, and is dropped only with that. */
  const closeTab = (id: number) => {
    const last = chat.tabs.length === 2;
    if (id === chat.active) move(() => chat.closeTab(id));
    else flushSync(() => chat.closeTab(id));
    // One conversation has no tabs.
    if (last) focusStart();
    else focusTab();
  };

  /** The arrows go round the tabs, Home and End to their ends, and Delete closes one. */
  const tabKeys = (event: KeyboardEvent) => {
    const count = chat.tabs.length;
    const at = chat.tabs.findIndex(({ id }) => id === chat.active);
    const to = { ArrowLeft: at - 1, ArrowRight: at + 1, Home: 0, End: count - 1 }[event.key];
    // Delete is of a tab: on the button that closes another one it would close the shown one.
    if (to === undefined && (event.key !== "Delete" || !(event.target as Element).matches('[role="tab"]'))) return;
    event.preventDefault();
    if (to === undefined) return closeTab(chat.active);
    move(() => chat.select(chat.tabs[(to + count) % count]!.id));
    focusTab();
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
          <p className="basis-full text-sm text-muted">
            An answer can take up to {turn.model === everydayModel ? "a minute" : "two minutes"}.
          </p>
        </div>
      );
    }
    if (turn.failed) {
      return (
        <div className="flex flex-col items-start gap-2">
          <div className="flex flex-col gap-1 border-l-4 border-link pl-3">
            <p>{wordsFor(turn.failed, chat.resends(turn), turn.model !== everydayModel, hasKey)}</p>
            {mayBeTheModel(turn) && (
              <p>The model you chose may not be open to your key. You can choose another one below.</p>
            )}
          </div>
          {/* A spoken question can be asked again only while its recording is there. */}
          {turn === turns.at(-1) && (turn.failed.reason !== "key" || hasKey) && (turn.asked || turn.extra?.audio) && (
            <button
              type="button"
              className="chip aria-disabled:opacity-40"
              aria-disabled={voicing}
              onClick={() => !voicing && then(() => chat.again(turn))()}
            >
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

  const asked = (question: string, heard = false) => (
    <p className="max-w-[90%] self-end border border-line bg-quiet px-3 py-2 whitespace-pre-wrap [overflow-wrap:anywhere]">
      {/* What a model says it heard is not shown as the visitor's own words. */}
      {heard ? <span className="text-muted">Google heard: </span> : <span className="sr-only">You asked: </span>}
      {question}
    </p>
  );

  const first = turns.length === 0 && !unsent;
  const modelSelect = <ModelSelect model={chat.model} onChange={chat.setModel} />;

  return (
    <aside
      ref={panel}
      data-chat
      aria-label="Ask AI"
      role={modal ? "dialog" : undefined}
      aria-modal={modal || undefined}
      tabIndex={-1}
      className="fixed inset-0 z-30 flex flex-col overflow-y-auto overscroll-contain bg-surface lg:left-auto lg:w-(--chat-width) lg:border-l lg:border-ink"
      onKeyDown={keys}
    >
      {/* Tighter on the narrowest phone, where "About you · saved" would else break. */}
      <div className="flex items-center gap-2 border-b border-line px-4 py-2 whitespace-nowrap max-[22.5rem]:px-2">
        <h2 className="mr-auto text-lg">Ask AI</h2>
        <button
          type="button"
          className={`chip max-[22.5rem]:px-2${chat.aboutOpen ? " chip-on" : ""}`}
          aria-expanded={chat.aboutOpen}
          aria-controls={chat.aboutOpen ? aboutId : undefined}
          onClick={chat.toggleAbout}
        >
          {profiled ? "About you · saved" : "About you"}
        </button>
        <button
          type="button"
          className="chip chip-icon"
          aria-label="Close"
          title="Close"
          onClick={() => leave(chat.close)}
        >
          <CloseIcon />
        </button>
      </div>
      {chat.aboutOpen && (
        <AboutYou
          id={aboutId}
          draft={chat.aboutDraft}
          onDraft={chat.setAboutDraft}
          answered={chat.answers}
          alone={!tabbed}
        />
      )}

      {tabbed && (
        <div className="border-b border-line px-4 py-1.5">
          <div role="tablist" aria-label="Conversations" className="flex gap-1 overflow-x-auto p-0.5" onKeyDown={tabKeys}>
            {chat.tabs.map(({ id, title, busy, unseen, failed }) => (
              // One chip with two buttons: a button cannot stand inside another.
              <div
                key={id}
                data-tab
                role="presentation"
                ref={id === chat.active ? inSight : undefined}
                className={`chip max-w-52 min-w-36 flex-1 gap-0 p-0 text-sm${id === chat.active ? " chip-on" : ""}`}
              >
                <button
                  id={tabId(id)}
                  type="button"
                  role="tab"
                  aria-selected={id === chat.active}
                  aria-controls={id === chat.active ? `${tabsId}-shown` : undefined}
                  aria-keyshortcuts="Delete"
                  tabIndex={id === chat.active ? 0 : -1}
                  title={title}
                  // The ring of the focus is drawn inside: the strip scrolls and would cut it off.
                  className="flex min-w-0 flex-1 cursor-pointer items-center justify-center gap-1.5 self-stretch rounded-(--round) pl-3 focus-visible:-outline-offset-2"
                  onClick={() => move(() => chat.select(id))}
                >
                  <span className="truncate">{title}</span>
                  {busy && (
                    <>
                      <Busy />
                      <span className="sr-only">, thinking</span>
                    </>
                  )}
                  {unseen && (
                    <>
                      <span aria-hidden className="text-link">{failed ? "!" : "●"}</span>
                      <span className="sr-only">{failed ? ", no answer" : ", answer ready"}</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  className="flex w-9 shrink-0 cursor-pointer items-center justify-center self-stretch rounded-(--round) focus-visible:-outline-offset-2"
                  aria-label={`Close conversation: ${title}`}
                  title="Close conversation"
                  // As with the tabs: only that of the shown one is a stop of the Tab key.
                  tabIndex={id === chat.active ? 0 : -1}
                  onClick={() => closeTab(id)}
                >
                  <CloseIcon />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
      {/* An answer in another conversation is in no log that a screen reader hears. */}
      <p aria-live="polite" className="sr-only">
        {/* It names the conversation, so that the line changes with each one and is said again. */}
        {chat.news &&
          `${chat.news.failed ? "No answer" : "An answer is ready"} in another conversation (${chat.news.id}: ${chat.news.title}).`}
      </p>

      <div
        ref={scroller}
        id={`${tabsId}-shown`}
        role={tabbed ? "tabpanel" : undefined}
        aria-labelledby={tabbed ? tabId(chat.active) : undefined}
        className="flex min-h-32 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain px-4 py-3"
      >
        {first && (
          <p className="text-muted">
            Say what you are after or how you want to grow, such as “AI conferences near Serbia in spring”.
          </p>
        )}
        {/* Always here, so that a screen reader says what is added. */}
        <div key={chat.active} ref={exchanges} role="log" aria-label="Conversation" className="flex flex-col gap-4 empty:-mt-3">
          {turns.map((turn) => (
            <div key={turn.id} className="flex flex-col gap-2">
              {asked(wordsOf(turn), wasHeard(turn))}
              {answered(turn)}
            </div>
          ))}
          {unsent && (
            <div className="flex flex-col gap-2">
              {asked(wordsOf(unsent))}
              <p className="text-sm text-muted">It is sent when your key is saved.</p>
            </div>
          )}
        </div>
        {!hasKey && (
          <KeyForm ref={keyField} onSaved={chat.keySaved}>
            {modelSelect}
          </KeyForm>
        )}
      </div>

      <div className="border-t border-line px-4 pt-2 pb-2">
        {chat.about && (
          <div data-about-event className="mb-2 flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <p className="mr-auto line-clamp-2 font-semibold [overflow-wrap:anywhere]">About: {chat.about.title}</p>
              <button
                type="button"
                className="chip chip-icon"
                aria-label="Stop asking about this event"
                title="Stop asking about this event"
                onClick={then(chat.dropAbout)}
              >
                <CloseIcon />
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {readyQuestions.map((text) => (
                <button
                  key={text}
                  type="button"
                  className="chip text-sm aria-disabled:opacity-40"
                  aria-disabled={chat.busy || !ready || voicing}
                  onClick={() => {
                    if (voicing) return;
                    // Without a key, on to what the question waits for.
                    if (chat.send(text) && !hasKey) focusStart();
                  }}
                >
                  {text}
                </button>
              ))}
            </div>
          </div>
        )}
        <form onSubmit={submit}>
          {recorder.recording ? (
            <RecordingBar
              seconds={recorder.seconds}
              full={recorder.full}
              disabled={chat.busy || !ready || recorder.sending}
              onSend={recorder.send}
              onCancel={recorder.cancel}
            />
          ) : (
            <div className="flex gap-2">
              {/* It grows with its text where the browser can size a field so; elsewhere it stays two lines. */}
              <textarea
                ref={questionField}
                rows={2}
                className="field field-sizing-content max-h-[calc(6lh+0.75rem+2px)] min-h-[calc(2lh+0.75rem+2px)] min-w-0 flex-1 resize-none py-1.5"
                aria-label={first ? "Describe what you want to find" : "Next question"}
                placeholder={first ? "Describe what you want to find…" : "Ask more…"}
                maxLength={MOST_QUESTION}
                value={chat.draft}
                onChange={(event) => chat.setDraft(event.target.value)}
                onKeyDown={sendOnEnter}
              />
              {recorder.supported && <MicButton disabled={chat.busy || !ready || recorder.asking} onClick={speak} />}
              {/* Only faded: a button that turns `disabled` under the focus drops it, and Esc with it. */}
              <button
                type="submit"
                className="btn btn-primary shrink-0 justify-center aria-disabled:opacity-40 max-sm:px-3"
                aria-disabled={chat.busy || !ready}
              >
                Send
              </button>
            </div>
          )}
          {recorder.problem && (
            <p role="alert" className="mt-1.5 border-l-4 border-link pl-3 text-sm">
              {recorder.problem}
            </p>
          )}
          {/* On a phone the panel covers what the page itself says about them. */}
          <p className="mt-1.5 text-sm text-muted">
            {ready
              ? "The AI can be wrong and sees no live data. Check before you rely on it."
              : "The events are not loaded, so nothing can be sent. Close this to see the list."}
          </p>
        </form>
        {hasKey && <div className="mt-2">{modelSelect}</div>}
        <div className="flex flex-wrap items-center gap-x-4 text-sm">
          <button
            type="button"
            className="min-h-10 cursor-pointer text-link underline"
            onClick={() => {
              move(chat.newConversation);
              focusStart();
            }}
          >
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
