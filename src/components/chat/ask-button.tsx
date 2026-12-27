"use client";

import { useSyncExternalStore, type Ref } from "react";
import { createPortal } from "react-dom";
import { Busy } from "./busy";
import type { Chat } from "./use-chat";

/** The head of a robot. */
const Robot = () => (
  <svg
    aria-hidden
    viewBox="0 0 24 24"
    width="24"
    height="24"
    className="shrink-0"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
  >
    <path d="M12 7.5v-4M1.75 11.5v5M22.25 11.5v5M9 17h6" />
    <path d="M4.5 7.5h15v13h-15z" />
    <path d="M10.5 1.5h3v3h-3zM8 11h2v2H8zM14 11h2v2h-2z" fill="currentColor" stroke="none" />
  </svg>
);

const never = () => () => {};
/** The place that the frame of the list page has for the button, ahead of what the page holds. */
const slot = () => document.getElementById("floating");

/** The way into the chat, at the bottom right while the panel is away. It says what the chat is doing. */
export function AskButton({ chat, ref }: { chat: Chat; ref: Ref<HTMLButtonElement> }) {
  const place = useSyncExternalStore(never, slot, () => null);
  const { status } = chat;

  return (
    <>
      {!chat.isOpen &&
        place &&
        createPortal(
          // Above the headers of the table, under an open menu of one.
          <button
            ref={ref}
            type="button"
            data-ask
            className="btn btn-primary fixed right-4 bottom-[calc(1rem+var(--ask-lift))] z-15 min-h-12 min-w-12 justify-center shadow-[0_4px_16px_rgb(0_0_0/0.35)] max-sm:px-3"
            onClick={chat.open}
          >
            <Robot />
            {status === "Thinking…" && <Busy />}
            {/* A phone has room for the icon, and for what the chat is doing when it does something. */}
            {status ? (
              <span>
                <span className="max-sm:sr-only">Ask AI · </span>
                {status}
              </span>
            ) : (
              <span className="max-sm:sr-only">Ask AI</span>
            )}
          </button>,
          place,
        )}
      {/* Said to a screen reader while the panel is away. It is no `status`: the count is the one. */}
      <span aria-live="polite" className="sr-only">
        {!chat.isOpen && status}
      </span>
    </>
  );
}
